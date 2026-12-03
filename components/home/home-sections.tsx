import Link from "next/link";

import { FOCUS_AREAS } from "@/lib/project-presentation";
import { howIWork } from "@/lib/site-content";
import type { Article } from "@/types";

const SECTION_HEADING_CLASS = "mb-5 text-xl font-semibold text-foreground md:text-2xl";

export function ExploreByFocus() {
  return (
    <dl data-testid="explore-by-focus" className="divide-y divide-border">
      {FOCUS_AREAS.map((area) => (
        <div key={area.key} className="py-2 first:pt-0">
          <dt>
            <Link
              href={`/explore/${area.key}`}
              data-testid={`explore-link-${area.key}`}
              className="inline-flex min-h-8 items-center font-medium text-link underline underline-offset-4"
            >
              {area.label}
            </Link>
          </dt>
          <dd className="mb-1 text-sm leading-relaxed text-muted-foreground">{area.description}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HowIWork() {
  return (
    <section aria-labelledby="how-i-work-heading" data-testid="how-i-work">
      <h2 id="how-i-work-heading" className={SECTION_HEADING_CLASS}>
        How I work
      </h2>
      <div className="grid gap-5">
        {howIWork.map((principle) => (
          <div key={principle.title} className="border-b border-border pb-4">
            <h3 className="font-medium text-foreground">{principle.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{principle.body}</p>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {principle.examples.map((example) => (
                <Link key={example.href} href={example.href} className="text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
                  {example.label}
                </Link>
              ))}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function articleTime(article: Article): number {
  const parsed = Date.parse(article.publishedAt || article.updatedAt || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function RecentWriting({ articles, limit = 3 }: { articles: Article[]; limit?: number }) {
  const recent = [...articles].sort((a, b) => articleTime(b) - articleTime(a)).slice(0, limit);
  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="writing-heading" data-testid="recent-writing" className="border-t border-border pt-5">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h2 id="writing-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
          Selected writing
        </h2>
        <span className="flex items-center gap-4 text-sm">
          <Link href="/articles" className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4">
            All writing
          </Link>
          <Link href="/work-logs" className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4">
            Work logs
          </Link>
        </span>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {recent.map((article) => (
          <li key={article.slug}>
            <Link
              href={article.href}
              className="group flex h-full min-w-0 flex-col gap-1 border-t border-border py-3"
            >
              <span className="font-medium leading-snug underline-offset-4 group-hover:text-link group-hover:underline">{article.title}</span>
              <span className="line-clamp-3 text-sm text-muted-foreground">
                {article.oneLiner || article.summary}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
