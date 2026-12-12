/**
 * Missed social-post alerts that work while the Raspberry Pi publisher and every
 * Content Manager app are offline. Every 15 minutes this reads the Social Posts
 * Notion data source (read-only) and emails the owner about approved posts that
 * are more than an hour past their time without publishing. It never writes to
 * Notion; the publisher itself holds such posts instead of posting them late.
 *
 * Resend idempotency keys make the same set of missed posts email at most once
 * per UTC day (a daily reminder while unresolved), with no extra storage.
 */
import { escapeHtml, sendEmail } from "./mail";

export interface MissedPostsEnv {
  /** A read-only Notion integration shared with the Social Posts database only. */
  SOCIAL_NOTION_TOKEN?: string;
  SOCIAL_POSTS_DATA_SOURCE_ID?: string;
  RESEND_API_KEY: string;
  CONTACT_TO_EMAIL: string;
  CONTACT_FROM_EMAIL: string;
}

/** Matches workflow.py MISSED_POST_GRACE_MINUTES and Content Manager's MissedPublications. */
export const GRACE_MS = 60 * 60 * 1000;
export const HELD_STATUS = "Missed — choose a new date in Content Manager";

export type MissedPost = { id: string; name: string; due: string; url: string };

type NotionProperty = Record<string, any> | undefined;
type NotionPage = { id: string; url?: string; properties: Record<string, NotionProperty> };

const text = (p: NotionProperty) =>
  ((p?.title ?? p?.rich_text ?? []) as { plain_text?: string }[]).map((t) => t.plain_text ?? "").join("").trim();
const checked = (p: NotionProperty) => p?.checkbox === true;

/** Deadline after which the publisher will not post it. Date-only rows get the whole day plus a time-zone margin. */
export function deadline(raw: string): number | null {
  const parsed = Date.parse(raw.length === 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(parsed)) return null;
  return raw.length === 10 ? parsed + 36 * 60 * 60 * 1000 : parsed + GRACE_MS;
}

export function missedPosts(pages: NotionPage[], now: Date): MissedPost[] {
  const missed: MissedPost[] = [];
  for (const page of pages) {
    const p = page.properties ?? {};
    const due = (p["post date"]?.date?.start as string | undefined) ?? "";
    if (!due || !checked(p["ready"]) || checked(p["posted"])) continue;
    if (checked(p["LinkedIn posted"]) || checked(p["Bluesky posted"]) || p["LinkedIn URL"]?.url || p["Bluesky URL"]?.url) continue;
    if (text(p["posting error"]) || p["Review Decision"]?.select?.name === "Declined") continue;
    const end = deadline(due);
    const start = Date.parse(due.length === 10 ? `${due}T00:00:00Z` : due);
    const held = p["Workflow Status"]?.select?.name === HELD_STATUS && start <= now.getTime();
    if (held || (end !== null && now.getTime() > end)) {
      missed.push({ id: page.id, name: text(p["Name"]) || "Untitled post", due, url: page.url ?? "" });
    }
  }
  return missed.sort((a, b) => Date.parse(a.due) - Date.parse(b.due) || a.name.localeCompare(b.name));
}

async function queryReadyUnposted(env: MissedPostsEnv): Promise<NotionPage[]> {
  const pages: NotionPage[] = [];
  let cursor: string | undefined;
  do {
    const res = await fetch(`https://api.notion.com/v1/data_sources/${env.SOCIAL_POSTS_DATA_SOURCE_ID}/query`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${env.SOCIAL_NOTION_TOKEN}`,
        "Notion-Version": "2025-09-03",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        filter: { and: [{ property: "ready", checkbox: { equals: true } }, { property: "posted", checkbox: { equals: false } }] },
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      }),
    });
    if (!res.ok) throw new Error(`notion_${res.status}`);
    const body = (await res.json()) as { results: NotionPage[]; has_more?: boolean; next_cursor?: string | null };
    pages.push(...body.results);
    cursor = body.has_more && body.next_cursor ? body.next_cursor : undefined;
  } while (cursor && pages.length < 1000);
  return pages;
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export function missedEmail(missed: MissedPost[]) {
  const subject = missed.length === 1 ? "A scheduled social post was missed" : `${missed.length} scheduled social posts were missed`;
  const intro =
    "These approved posts did not publish at their scheduled time and will not be posted late automatically. " +
    "Open Content Manager and choose how to reschedule them (Calendar → Missed posts).";
  const lines = missed.map((m) => `• ${m.name} — was due ${m.due}${m.url ? ` — ${m.url}` : ""}`);
  const text = `${intro}\n\n${lines.join("\n")}\n\ncontentmanager://calendar`;
  const html =
    `<p>${escapeHtml(intro)}</p><ul>` +
    missed.map((m) => `<li><strong>${escapeHtml(m.name)}</strong> — was due ${escapeHtml(m.due)}${m.url ? ` — <a href="${escapeHtml(m.url)}">Notion</a>` : ""}</li>`).join("") +
    `</ul><p><a href="contentmanager://calendar">Open Content Manager</a></p>`;
  return { subject, text, html };
}

export async function checkMissedPosts(env: MissedPostsEnv, now = new Date()): Promise<{ status: string; missed?: number }> {
  if (!env.SOCIAL_NOTION_TOKEN || !env.SOCIAL_POSTS_DATA_SOURCE_ID || !env.RESEND_API_KEY || !env.CONTACT_TO_EMAIL) {
    return { status: "unconfigured" };
  }
  const missed = missedPosts(await queryReadyUnposted(env), now);
  if (!missed.length) return { status: "none", missed: 0 };
  const day = now.toISOString().slice(0, 10);
  const key = `missed-posts-${day}-${await sha256(missed.map((m) => `${m.id}|${m.due}`).join(","))}`;
  const receipt = await sendEmail(env as any, { to: env.CONTACT_TO_EMAIL, ...missedEmail(missed), idempotencyKey: key });
  return { status: receipt ? "emailed" : "email_failed", missed: missed.length };
}
