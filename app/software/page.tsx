import Link from "next/link";

import { ContentPage } from "@/components/layout/content-page";
import catalog from "@/content/software-catalog.json";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "Get my software",
  "Free apps, Mac downloads, command-line tools, browser apps and firmware by Zachary Sturman, grouped by platform.",
  "/software",
);

type CatalogItem = {
  name: string;
  slug: string;
  blurb: string;
  version?: string;
  action: string;
  url: string;
  install?: string;
  license?: string;
  source?: string;
  secondary?: { label: string; url: string };
};

const isExternal = (url: string) => /^https?:/.test(url);

function ActionLink({ href, children, primary = false }: { href: string; children: React.ReactNode; primary?: boolean }) {
  const className = primary
    ? "inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    : "inline-flex min-h-11 items-center px-1 text-sm underline underline-offset-4";
  return isExternal(href)
    ? <a href={href} className={className} rel="noopener">{children}</a>
    : <Link href={href} className={className}>{children}</Link>;
}

export default function SoftwarePage() {
  const groups = catalog.groups as Array<{ key: string; title: string; method: string; items: CatalogItem[] }>;
  return (
    <ContentPage
      title="Get my software"
      wide
      testId="software-page"
      intro={<>Everything here is free to download or use. Links were last checked on {catalog.verifiedAt}. Research and unfinished work lives in the <Link href="/lab" className="text-link underline underline-offset-4">Lab</Link>.</>}
    >
      <nav aria-label="Platforms" className="mb-10 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {groups.map((group) => (
          <a key={group.key} href={`#${group.key}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{group.title}</a>
        ))}
      </nav>
      <div className="space-y-14">
        {groups.map((group) => (
          <section key={group.key} id={group.key} aria-labelledby={`${group.key}-heading`} className="scroll-mt-6">
            <h2 id={`${group.key}-heading`} className="text-2xl font-semibold tracking-tight">{group.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{group.method}</p>
            <ul className="mt-5 grid gap-5 md:grid-cols-2">
              {group.items.map((item) => (
                <li key={`${group.key}-${item.name}`} data-testid="software-item" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="text-lg font-semibold"><Link href={`/projects/${item.slug}`} className="hover:underline">{item.name}</Link></h3>
                    <span className="text-xs text-muted-foreground">
                      {[item.version ? `v${item.version}` : null, "Free", item.license ? `Open source · ${item.license}` : item.source ? "Source available" : null].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{item.blurb}</p>
                  {item.install ? (
                    <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed"><code>{item.install}</code></pre>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
                    <ActionLink href={item.url} primary>{item.action}</ActionLink>
                    {item.secondary ? <ActionLink href={item.secondary.url}>{item.secondary.label}</ActionLink> : null}
                    {item.source ? <ActionLink href={item.source}>Source code</ActionLink> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </ContentPage>
  );
}
