import { pageMetadata } from "@/lib/site-metadata";
import { ProductActions } from "@/components/products/product-sections";
import { loadProjectAssetPath } from "@/lib/load-projects";
import type { Metadata } from "next";
import Link from "next/link";
import { PageColumn, PageFrame } from "@/components/layout/page-frame";
const routeMetadata: Metadata = { title: "Home Page: App Dashboard", description: "A quiet Mac dashboard for apps, attention, and Shortcuts.", alternates: { canonical: "/home-page" } };
export const metadata: Metadata = { ...routeMetadata, ...pageMetadata('Home Page: App Dashboard', routeMetadata.description || 'Product information, availability, and ways to explore.', '/home-page') };
export default async function HomePage() {
  const setupImage = await loadProjectAssetPath("home-page", "workspace-setup");
  return <PageFrame as="main" className="py-10 md:py-16"><PageColumn className="space-y-8 leading-relaxed">
    <header className="space-y-5"><p className="text-sm text-muted-foreground">Native Mac app · macOS 14.4+</p><h1 className="text-4xl font-semibold">Home Page</h1><p className="text-2xl">Your apps. One place to begin.</p><p>Bring app updates, configurable cards and small source-owned actions into a daily workspace. Today keeps your cards together; Updates collects what needs attention; Apps &amp; Setup guides each connection.</p><p className="font-medium">Version 1.0 is available on the Mac App Store.</p></header>
    <figure className="space-y-2">{/* eslint-disable-next-line @next/next/no-img-element -- static export serves the pre-optimized WebP */}
      <img src={setupImage} alt="Home Page first-run setup with Today, Updates and Apps & Setup in the sidebar" width={1280} height={800} className="w-full rounded-xl border" /><figcaption className="text-sm text-muted-foreground">Actual first-run screen from an isolated preview. No live source data is shown.</figcaption></figure>
    <section className="space-y-3"><h2 className="text-2xl font-semibold">Bring your apps together</h2><p>Add any installed application or website. Favorite and reorder launchers. Connect named Shortcuts to use actions that other apps expose through App Intents, and display their returned text on a card. Home Page does not enumerate private intents or embed another app&apos;s widgets.</p><p>Participating apps connect through their own permissions and supported source versions. No shared-folder setup is required for normal native connections. Third-party apps can also work through named Shortcuts.</p></section>
    <section className="space-y-3"><h2 className="text-2xl font-semibold">Choose what each app shares</h2><p>Compare installation codes and approve capabilities in the source app. Reads and writes have separate grants. Compatible source versions can support tasks, text-card study and numeric check-ins; other connections supply summaries. Some reads require opening the source app. Apps retain their own data and mutation handlers.</p><p>Create multiple cards for a source, choose heights and visible actions, expand details, and arrange your workspace. Named Shortcuts remain available for third-party actions.</p></section>
    <section className="space-y-3"><h2 className="text-2xl font-semibold">Attention without extra banners</h2><p>Search, dismiss and snooze source-provided updates in one action center. Cards preserve last-good information and label stale data and connection errors. Keep Home Page in the menu bar, open it at login or add a desktop widget. It sends no system notification banners and never installs backend services.</p></section>
    <ProductActions slug="home-page" />
        <footer className="flex flex-wrap gap-5 border-t pt-5"><Link href="/home-page/support" className="underline">Setup &amp; support</Link><Link href="/home-page/privacy" className="underline">Privacy policy</Link><Link href="/contact" className="underline">Contact</Link></footer>
  </PageColumn></PageFrame>;
}
