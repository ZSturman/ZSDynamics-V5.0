import Link from "next/link";

import { PageFrame } from "@/components/layout/page-frame";
import { FooterAnalyticsLink } from "@/components/analytics/footer-analytics-link";
import { loadPersonalLinks } from "@/lib/personal-links";

const linkClass = "inline-flex min-h-9 items-center text-sm underline decoration-border underline-offset-4 hover:text-link hover:decoration-current";

/** The other profiles stay in the structured data (person-json-ld.tsx). */
const FOOTER_PROFILES: ReadonlySet<string> = new Set(["email", "github", "linkedin"]);

export function SiteFooter() {
  const links = loadPersonalLinks().links.filter(({ key }) => FOOTER_PROFILES.has(key));

  return (
    <footer data-testid="site-footer" className="border-t border-border text-muted-foreground">
      <PageFrame className="flex flex-wrap items-center gap-x-4 gap-y-2 py-7">
        <p className="w-full text-sm sm:mr-auto sm:w-auto">© {new Date().getFullYear()} Zachary Sturman</p>
        <nav aria-label="Professional profiles" data-testid="site-footer-profiles" className="flex flex-wrap gap-x-4">
          {links.map(({ key, href, label }) => (
            <FooterAnalyticsLink
              key={key}
              href={href}
              target={href.startsWith("https://") ? "_blank" : undefined}
              rel={href.startsWith("https://") ? "noreferrer" : undefined}
              data-testid={`site-footer-profile-link-${key}`}
              data-analytics-skip="true"
              data-analytics-surface="site_footer"
              analytics={{ type: "social", network: key }}
              className={linkClass}
            >
              {label}
            </FooterAnalyticsLink>
          ))}
        </nav>
        <nav aria-label="Footer" data-testid="site-footer-resume" className="flex flex-wrap gap-x-4">
          <Link href="/resume" className={linkClass}>Résumé</Link>
          <Link href="/privacy" className={linkClass}>Privacy</Link>
        </nav>
      </PageFrame>
    </footer>
  );
}
