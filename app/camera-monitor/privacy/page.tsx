import type { Metadata } from "next";
import Link from "next/link";
import { PageColumn, PageFrame } from "@/components/layout/page-frame";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = pageMetadata(
  "Camera Monitor Privacy Policy",
  "How Camera Monitor handles camera feeds, connection credentials and optional alerts.",
  "/camera-monitor/privacy",
);

export default function CameraMonitorPrivacyPage() {
  return (
    <PageFrame as="main" className="py-10">
      <PageColumn className="space-y-6 leading-relaxed">
        <Link href="/projects/camera-monitor" className="underline">Camera Monitor</Link>
        <h1 className="text-3xl font-semibold">Privacy Policy</h1>
        <p className="text-muted-foreground">Effective January 1, 2027</p>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Camera feeds and connections</h2>
          <p>Camera Monitor connects to the cameras and services you choose. Those services receive connection requests and any credentials required for authentication. They may process requests or retain recordings under their own settings and policies. The app developer does not receive your feeds, recordings, or credentials through Camera Monitor. The app has no advertising, tracking, or developer analytics.</p>
          <p>With permission, the app can discover devices on your local network or show live video from a camera attached to your device. Video from an attached camera stays on the device.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Local storage and optional services</h2>
          <p>The app stores connection profiles and cached previews on your device. Saved credentials use the Apple Keychain. If you set up ntfy alerts, the app connects to the alert server and topic you choose. If you export a recording or save a picture, the copy goes to the destination you select. Saving to Photos asks for permission to add pictures; the app cannot see your other photos.</p>
          <p>Remove a connection in the app or revoke Camera and Local Network access in system settings. Manage recordings held by a camera or server through that service. Exported copies can be deleted from the destination where you saved them.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Support</h2>
          <p>Information you share with support is used to respond to your request. Avoid sharing feeds, recordings or credentials. This website has separate privacy practices.</p>
          <p><Link href="/contact" className="underline">Contact support</Link> · <Link href="/privacy" className="underline">Website privacy</Link></p>
        </section>
      </PageColumn>
    </PageFrame>
  );
}
