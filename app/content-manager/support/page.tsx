import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import Link from "next/link";
import { PageColumn, PageFrame } from "@/components/layout/page-frame";

const textOnlyProperties = [
  ["Name", "Title", "Your internal draft title"],
  ["content", "Text", "LinkedIn draft text"],
  ["content short", "Text", "Bluesky draft text"],
  ["platform", "Multi-select", "Add LinkedIn and Bluesky as options"],
  ["post date", "Date", "Optional until you select a schedule"],
  ["ready", "Checkbox", "Leave unchecked for a new draft"],
  ["Approved Payload Fingerprint", "Text", "Filled by the app when you approve"],
  ["No Media", "Checkbox", "Check for a text-only post"],
  ["Review Decision", "Select", "Add Declined as an option"],
  ["posted", "Checkbox", "Leave unchecked for a new draft"],
] as const;

const routeMetadata: Metadata = { title: "Social Posts Content Manager — Setup & Support", alternates: { canonical: "/content-manager/support" } };
export const metadata: Metadata = { ...routeMetadata, ...pageMetadata('Social Posts Content Manager — Setup & Support', routeMetadata.description || 'Setup, requirements, and troubleshooting.', '/content-manager/support') };
export default function SupportPage() {
  return <PageFrame as="main" className="py-10"><PageColumn className="space-y-6 leading-relaxed">
    <Link href="/content-manager" className="underline">Social Posts Content Manager</Link><h1 className="text-3xl font-semibold">Setup &amp; Support</h1>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Get started</h2>
      <p>Install the <a href="https://apps.apple.com/us/app/social-posts-content-manager/id6825601148" className="underline">iPhone and iPad app</a>, or choose <strong>Try offline demo</strong> in the app to practice with fictional drafts. Your live drafts come from a private database in your own Notion workspace.</p>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Create a private database in your workspace</h2>
      <p>Create a full-page table called Social Posts in Notion and limit general access to invited people. Add these properties with the exact names shown to try the text-only review workflow.</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Notion properties for text-only social review</caption>
          <thead><tr className="border-b"><th scope="col" className="py-2 pr-4">Property</th><th scope="col" className="pr-4">Type</th><th scope="col">Setup</th></tr></thead>
          <tbody>{textOnlyProperties.map(([name, type, detail]) => (
            <tr key={name} className="border-b"><th scope="row" className="py-2 pr-4 font-medium">{name}</th><td className="pr-4">{type}</td><td>{detail}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <p>Add one sample row. For LinkedIn, fill <strong>content</strong> and select LinkedIn. For Bluesky, fill <strong>content short</strong> and select Bluesky. Check <strong>No Media</strong> for this first draft.</p>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Connect your database</h2>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Create a <a href="https://www.notion.com/help/create-integrations-with-the-notion-api" className="underline">Notion internal connection</a> in your workspace. Enable Read content for review and Update content for edits, scheduling, approval and declining. Keep the integration token private.</li>
        <li>Open your Social Posts database in Notion and use its page menu to add the connection under <strong>Connections</strong>. Grant access directly on the database.</li>
        <li>Copy the link to your full-page database. In Content Manager, open <strong>Settings → Notion</strong>. Paste your database link or ID and your integration token, then tap <strong>Connect</strong>. The app verifies access with Notion and stores the token in this device&apos;s Keychain.</li>
        <li>Open <strong>Review</strong> and refresh to find your sample draft. Publishing requires a separate workflow that you configure for your workspace.</li>
      </ol>
    </section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Connect generation on Mac</h2><p>For mobile generation, configure the Mac service and verify the generation connection in the mobile app&apos;s Settings. Open Generate to start a job and follow its progress. Social draft review uses its own Notion connection.</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Make a decision</h2><p>Use Edit to change the LinkedIn or Bluesky text, then Save. Save or revert date changes before approving. Mark Ready asks for confirmation and approves the saved version. Reject &amp; Next declines the draft and opens the next; Calendar → All lets you restore declined drafts. Next skips a draft without changing it.</p><p>Approval needs a selected destination, valid destination text, and exactly one selected publication image unless No Media is enabled in the existing workspace. Missing media or content changes are reported without approving.</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Troubleshooting</h2><p>If drafts are missing, refresh and check the token&apos;s database access. Approved, posted, declined and deferred posts are excluded from Review. Calendar has Upcoming, Posted and All scopes.</p><p>If saving reports a conflict, another device or automation changed the text. Keep your edit somewhere safe, refresh and review the current version before trying again. Never send a token with a support request.</p><p>Removing the token in Settings clears this device&apos;s loaded posts and widget snapshot. It does not delete or disconnect the Notion workspace on other devices.</p></section>
    <p><Link href="/contact" className="underline">Contact Zachary Sturman</Link> with your app version, device and a description of the issue. <Link href="/content-manager/privacy" className="underline">Privacy policy</Link>.</p>
  </PageColumn></PageFrame>;
}
