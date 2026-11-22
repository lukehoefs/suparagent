"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/use-i18n";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";

type HostedState = { available: boolean; signedIn: boolean; active: boolean };
type Bridge = { hostedWorkspace?(action: "status" | "open"): Promise<HostedState> };

// Desktop app only, and only while the app offers it: the shell answers "unavailable" otherwise,
// so this card never shows in a browser or in a build with the feature off.
export function HostedWorkspaceCard() {
  const t = useT();
  const [state, setState] = useState<HostedState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bridge = (typeof window === "undefined" ? undefined : (window.suparagent as Bridge | undefined));

  useEffect(() => {
    let live = true;
    bridge?.hostedWorkspace?.("status").then(value => { if (live) setState(value); }).catch(() => {});
    return () => { live = false; };
  }, [bridge]);

  if (!state?.available || !bridge?.hostedWorkspace) return null;
  const open = bridge.hostedWorkspace;
  return (
    <SettingsCard
      title={t("privacy.hosted.title")}
      description={t("privacy.hosted.body")}
      action={(
        <Button disabled={busy || !state.signedIn} loading={busy} onClick={() => {
          setBusy(true); setError(null);
          void open("open").then(setState)
            .catch(err => setError(err instanceof Error ? t("privacy.hosted.failed", { reason: err.message }) : t("privacy.hosted.failedPlain")))
            .finally(() => setBusy(false));
        }}>{busy ? t("privacy.hosted.opening") : t("privacy.hosted.open")}</Button>
      )}
    >
      <p className="text-small text-muted">{t("privacy.hosted.note")}</p>
      {!state.signedIn && <Banner tone="info">{t("privacy.hosted.signInFirst")}</Banner>}
      {error && <Banner tone="danger">{error}</Banner>}
    </SettingsCard>
  );
}
