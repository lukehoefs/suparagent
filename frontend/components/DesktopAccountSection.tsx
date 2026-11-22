"use client";

import { useEffect, useState } from "react";
import { ApiError, request } from "@/lib/api";
import { clearAndReload } from "@/lib/swr";
import { useT } from "@/lib/use-i18n";
import type { DesktopAccountStatus } from "./DesktopAccountLogin";
import { DesktopAccountDanger } from "./DesktopAccountDanger";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

// The desktop app's account: who is signed in, signing out (which asks first and locks this local
// profile) and, apart from it, the two actions that erase data (DesktopAccountDanger).
export function DesktopAccountSection() {
  const t = useT();
  const [account, setAccount] = useState<DesktopAccountStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    let live = true;
    request<DesktopAccountStatus>("/desktop-account/status").then(value => { if (live) setAccount(value); }).catch(err => {
      if (live && !(err instanceof ApiError && err.status === 404)) setError(err instanceof Error ? t("privacy.app.readFailed", { reason: err.message }) : t("privacy.app.readFailedPlain"));
    });
    return () => { live = false; };
  }, [t]);
  if (!account && !error) return null;
  const signOut = () => {
    setConfirming(false);
    setBusy(true); setError(null);
    void request<{ revoked: boolean }>("/desktop-account/logout", { method: "POST" }).then(clearAndReload).catch(err => {
      setError(err instanceof Error ? t("privacy.app.signOutFailed", { reason: err.message }) : t("privacy.app.signOutFailedPlain"));
      setBusy(false);
    });
  };
  return (
    <SettingsCard
      title={t("privacy.app.title")}
      description={account ? (account.signed_in ? t("privacy.app.signedInAs", { email: account.email ?? "" }) : t("privacy.app.signedOut")) : undefined}
      action={account?.signed_in ? (
        <Button variant="deny" loading={busy} data-setting-focus="setting-account-app" onClick={() => setConfirming(true)}>
          {busy ? t("privacy.app.signingOut") : t("privacy.app.signOut")}
        </Button>
      ) : undefined}
    >
      <p className="text-small text-muted">{t("privacy.app.lockNote")}</p>
      {error && <Banner tone="danger">{error}</Banner>}
      {account?.signed_in && (
        <div className="flex flex-col items-start gap-2 border-t border-line pt-4">
          <DesktopAccountDanger kind="reset" onDone={clearAndReload} />
          <DesktopAccountDanger kind="delete" onDone={clearAndReload} />
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("privacy.app.signOutTitle")}
        description={t("privacy.app.lockNote")}
        confirmLabel={t("privacy.signOut")}
        cancelLabel={t("common.cancel")}
        danger
        onConfirm={signOut}
      />
    </SettingsCard>
  );
}
