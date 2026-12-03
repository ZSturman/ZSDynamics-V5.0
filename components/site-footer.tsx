import Link from "next/link";

import { PageFrame } from "@/components/layout/page-frame";
import { FooterAnalyticsLink } from "@/components/analytics/footer-analytics-link";
import { loadPersonalLinks } from "@/lib/personal-links";
import { profile } from "@/lib/site-content";

const linkClass = "inline-flex min-h-9 items-center text-sm underline decoration-border underline-offset-4 hover:text-link hover:decoration-current";

export function SiteFooter() {
  const { links } = loadPersonalLinks();

  return (
    <footer data-testid="site-footer" className="border-t border-border text-muted-foreground">
      <PageFrame className="grid gap-x-8 gap-y-3 py-7 md:grid-cols-[1fr_auto] md:items-center">
        <p className="text-sm">© {new Date().getFullYear()} Zachary Sturman</p>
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
        <nav aria-label="Footer" data-testid="site-footer-resume" className="flex flex-wrap gap-x-4 md:col-span-2">
          <Link href="/resume" className={linkClass}>Résumé</Link>
          <FooterAnalyticsLink href={profile.resumeUrl} target="_blank" rel="noreferrer" data-testid="site-footer-resume-view" data-analytics-skip="true" data-analytics-surface="site_footer" analytics={{ type: "resume_view", url: profile.resumeUrl }} className={linkClass}>
            View PDF
          </FooterAnalyticsLink>
          <FooterAnalyticsLink href={profile.resumeUrl} download={profile.resumeFileName} data-testid="site-footer-resume-download" data-analytics-skip="true" data-analytics-surface="site_footer" analytics={{ type: "resume_download", url: profile.resumeUrl }} className={linkClass}>
            Download PDF
          </FooterAnalyticsLink>
          <Link href="/privacy" className={linkClass}>Privacy</Link>
        </nav>
      </PageFrame>
    </footer>
  );
}
