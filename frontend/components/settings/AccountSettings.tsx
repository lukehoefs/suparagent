"use client";

import { DesktopAccountSection } from "@/components/DesktopAccountSection";
import { HostedWorkspaceCard } from "@/components/HostedWorkspaceCard";
import { DesktopPermissions } from "@/components/DesktopPermissions";
import { DevicesSection } from "@/components/DevicesSection";
import { HistoryExport } from "@/components/HistoryExport";
import { useT } from "@/lib/use-i18n";
import { YourAccountCard } from "./workspace/YourAccountCard";
import { Applies } from "./Applies";
import { useSession } from "@/components/AuthGate";

// Account & privacy: one SettingsCard per block (the app account, the hosted workspace, devices, your
// account, your history, this computer's permissions), each shown only where it applies. The anchors
// stay here (lib/settings-registry.test.mjs reads this file for them). A block only takes room when it
// shows a card (has-[section]), so the desktop-only blocks leave no gap in a browser.
const BLOCK = "flex flex-col gap-5 has-[section]:mt-5";

export function AccountSettings() {
  const t = useT();
  // The app account and the hosted-workspace card are the owner's; a member's session is refused them.
  const { session } = useSession();
  const fullAccess = session === null || session.scopes.includes("admin");
  return <div className="flex flex-col">
    <p className="flex flex-wrap items-center gap-2 text-small text-muted"><Applies when="now" />{t("privacy.applies")}</p>
    <div id="setting-account-app" data-setting-id="setting-account-app" data-setting-root data-setting-container tabIndex={-1} className={BLOCK}>
      {fullAccess && <DesktopAccountSection />}
      {fullAccess && <HostedWorkspaceCard />}
      <span id="setting-account-reset" className="sr-only" />
      <span id="setting-account-delete" className="sr-only" />
    </div>
    <div id="setting-account-devices" data-setting-id="setting-account-devices" data-setting-root data-setting-container tabIndex={-1} className={BLOCK}>
      <span id="setting-account-device-list" className="sr-only" />
      <span id="setting-account-device-access" className="sr-only" />
      <span id="setting-account-device-name" className="sr-only" />
      {/* A hosted workspace signs people in with a grant, so a pairing code or a device session could not be used. */}
      {session?.kind !== "grant" && <DevicesSection />}
    </div>
    {/* The people list, invitations and roles moved to Settings > Members (/settings/members/). */}
    <div id="setting-account-your-account" data-setting-id="setting-account-your-account" data-setting-container tabIndex={-1} className={BLOCK}>
      <YourAccountCard />
    </div>
    <div id="setting-account-history" data-setting-id="setting-account-history" data-setting-container tabIndex={-1} className={BLOCK}>
      <HistoryExport />
    </div>
    <div id="setting-account-permissions" data-setting-id="setting-account-permissions" data-setting-root data-setting-container tabIndex={-1} className={BLOCK}>
      <span id="setting-account-accessibility" className="sr-only" />
      <span id="setting-account-screen-recording" className="sr-only" />
      <DesktopPermissions />
    </div>
  </div>;
}
