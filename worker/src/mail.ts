export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// Resend email
// ---------------------------------------------------------------------------

export async function sendEmail(
  env: { RESEND_API_KEY: string; CONTACT_FROM_EMAIL: string },
  payload: {
    to: string;
    subject: string;
    html: string;
    text: string;
    replyTo?: string;
    attachments?: Array<{ filename: string; content: string }>;
    idempotencyKey?: string;
    headers?: Record<string, string>;
  },
): Promise<{ id?: string } | null> {
  if (!env.RESEND_API_KEY) return null;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(payload.idempotencyKey
          ? { "Idempotency-Key": payload.idempotencyKey }
          : {}),
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from: env.CONTACT_FROM_EMAIL,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        reply_to: payload.replyTo,
        headers: payload.headers,
        ...(payload.attachments?.length
          ? { attachments: payload.attachments }
          : {}),
      }),
    });
    if (!res.ok) return null;
    const receipt = await res.json<{ id?: string }>().catch(() => null);
    return { id: receipt?.id };
  } catch {
    return null;
  }
}
