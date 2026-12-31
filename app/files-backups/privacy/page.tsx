import type { Metadata } from "next";
import Link from "next/link";
import { PageColumn, PageFrame } from "@/components/layout/page-frame";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = pageMetadata(
  "Files & Backups Privacy Policy",
  "How Files & Backups handles your files, photos, connection credentials and optional sharing between devices.",
  "/files-backups/privacy",
);

export default function FilesBackupsPrivacyPage() {
  return (
    <PageFrame as="main" className="py-10">
      <PageColumn className="space-y-6 leading-relaxed">
        <p>Files &amp; Backups for iPhone, iPad and Mac</p>
        <h1 className="text-3xl font-semibold">Privacy Policy</h1>
        <p className="text-muted-foreground">Effective December 30, 2026</p>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Your files and servers</h2>
          <p>Files &amp; Backups connects only to the folders, drives and servers you add. Your files go directly between your device and those locations. The app developer does not receive your files, photos, file names, addresses or passwords. The app has no account, advertising, tracking or developer analytics.</p>
          <p>A server you connect to receives your requests and sign-in details, and may keep logs or files under its own settings.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">What stays on your device</h2>
          <p>The app stores your locations, settings and transfer history on your device. Passwords and access tokens are in the Apple Keychain. Files waiting to be uploaded are copied into the app&apos;s own storage until the transfer finishes.</p>
          <p>If you turn on &quot;Use on My Other Devices&quot; for a location, Apple&apos;s iCloud Keychain shares that location and its password with your devices, end-to-end encrypted. It is off unless you turn it on.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Permissions</h2>
          <p>Photos: only for Phone Backup, to copy the photos and videos you allow to the location you choose. Nothing in your library is changed. Local network: to find and reach your own servers. Camera: only to scan a pairing code for your own server; no picture is saved. You can withdraw each permission in system settings.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Deleting your information</h2>
          <p>Remove a location in the app to delete its saved password from that device. Deleting the app removes its settings and waiting transfers. Files you copied to a drive or server stay there until you delete them.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Support</h2>
          <p>Information you share with support is used to respond to your request. Please leave out passwords and private files. This website has separate privacy practices.</p>
          <p><Link href="/contact" className="underline">Contact support</Link> · <Link href="/privacy" className="underline">Website privacy</Link></p>
        </section>
      </PageColumn>
    </PageFrame>
  );
}
