import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import Link from "next/link";
import { PageColumn, PageFrame } from "@/components/layout/page-frame";
import { GroundedMemoryDemo } from "@/components/project-demos/grounded-memory-demo";

const description = "Teach a learner what things are and watch it test itself before every answer. The real recognizer, running in your browser.";
const routeMetadata: Metadata = { title: "Grounded Memory — Try the learner", description };
export const metadata: Metadata = { ...routeMetadata, ...pageMetadata("Grounded Memory — Try the learner", description, "/grounded-memory/demo") };

export default function DemoPage() {
  return <PageFrame as="main" className="py-10"><PageColumn className="max-w-4xl space-y-8">
    <header className="space-y-3">
      <Link className="text-sm underline" href="/projects/grounded-memory">← Grounded Memory</Link>
      <p className="text-sm font-medium text-primary">Interactive browser demo · The real learner, not a mock-up</p>
      <h1 className="text-3xl font-semibold">Teach it what things are</h1>
      <p>It starts knowing nothing. Name what it shows you, correct it when it is wrong, and watch it begin to recognize staplers, mugs and hammers it has never seen — and ask about scissors, kettles and padlocks instead of guessing.</p>
      <p className="text-sm text-muted-foreground">This page runs the same recognition as the Grounded Memory iPhone app and Mac learner, ported to TypeScript and checked against the Python reference on the same test fixture. Features come from DINOv2-small. Memory lives in this tab until you refresh; nothing is sent anywhere.</p>
    </header>
    <GroundedMemoryDemo />
    <footer className="space-y-4 border-t pt-6 text-sm text-muted-foreground">
      <p>Differences from the iPhone app: the app outlines objects with Apple Vision and lets you tap one; here the teacher&apos;s box (samples) or the centre of the frame (your photos) is used. The app also uses where a photo was taken as evidence. Sample photos are freely licensed images from Wikimedia Commons; each is credited under it.</p>
      <div className="flex flex-wrap gap-4"><Link href="/projects/grounded-memory" className="rounded-lg border px-5 py-3 text-foreground">Project story</Link></div>
    </footer>
  </PageColumn></PageFrame>;
}
