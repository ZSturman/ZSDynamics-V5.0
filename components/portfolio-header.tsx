import Link from "next/link";

import { FooterAnalyticsLink } from "@/components/analytics/footer-analytics-link";
import { profile } from "@/lib/site-content";

export function PortfolioHeader() {
  return (
    <header data-testid="portfolio-introduction" data-analytics-section="home_hero" className="pb-10 pt-8 sm:pb-14 sm:pt-13 md:pt-17">
      <h1 className="text-balance text-5xl font-semibold tracking-[-0.055em] sm:text-6xl lg:text-7xl">{profile.name}</h1>
      <p data-testid="profile-headline" className="mt-5 max-w-3xl text-pretty text-xl leading-snug tracking-tight sm:text-2xl lg:text-[1.75rem]">
        {profile.intro}
      </p>
      <p data-testid="profile-availability" className="mt-4 max-w-3xl text-pretty leading-relaxed">
        <span className="font-medium">{profile.opportunities}</span>{" "}
        <span className="text-muted-foreground">{profile.location}.</span>
      </p>
      <dl data-testid="profile-capabilities" className="mt-5 grid max-w-3xl gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {profile.capabilities.map(({ area, tools }) => (
          <div key={area}>
            <dt className="font-medium">{area}</dt>
            <dd className="text-muted-foreground">{tools}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm" data-testid="profile-actions">
        <FooterAnalyticsLink
          href={profile.resumeUrl}
          download={profile.resumeFileName}
          data-testid="hero-resume-download"
          data-analytics-skip="true"
          data-analytics-surface="home_hero"
          analytics={{ type: "resume_download", url: profile.resumeUrl }}
          className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4"
        >
          Download résumé (PDF)
        </FooterAnalyticsLink>
        <Link href="/contact" data-testid="hero-contact" className="inline-flex min-h-11 items-center underline decoration-border underline-offset-4 hover:text-link hover:decoration-current">
          Contact
        </Link>
      </div>
    </header>
  );
}
