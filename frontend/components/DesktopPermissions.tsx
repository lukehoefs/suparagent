"use client";

import { useEffect, useState } from "react";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { StatusText } from "@/components/ui/StatusPill";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { useT } from "@/lib/use-i18n";

type Permissions = { supported: boolean; accessibility: boolean; screen_recording: boolean };

export function DesktopPermissions() {
  const t = useT();
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const refresh = () => void window.suparagent?.desktopPermissions?.("status").then(value => { if (live) { setPermissions(value); setError(null); } }).catch(() => { if (live) setError(t("appSettings.permissions.error.check")); });
    refresh();
    window.addEventListener("focus", refresh);
    return () => { live = false; window.removeEventListener("focus", refresh); };
  }, [t]);
  async function check(action: "status" | "accessibility" | "screen_recording") {
    setBusy(true); setError(null);
    try {
      const value = await window.suparagent?.desktopPermissions?.(action);
      if (value) setPermissions(value);
    } catch { setError(t("appSettings.permissions.error.openCheck")); }
    finally { setBusy(false); }
  }
  if (!permissions?.supported && !error) return null;
  // Each permission with its state as a word and an icon (never colour alone), and the button that opens
  // the system's own settings for it.
  const rows = permissions ? ([
    ["accessibility", t("appSettings.permissions.accessibility"), permissions.accessibility],
    ["screen_recording", t("appSettings.permissions.screenRecording"), permissions.screen_recording],
  ] as const) : [];
  return (
    <SettingsCard
      title={t("appSettings.permissions.title")}
      description={t("appSettings.permissions.description")}
      action={<Button size="sm" disabled={busy} onClick={() => void check("status")}>{t("appSettings.permissions.checkAgain")}</Button>}
    >
      {rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map(([action, label, granted]) => (
            <li key={action} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="text-body text-ink">{label}</span>
                <StatusText status={granted ? "done" : "waiting"}>{t(granted ? "appSettings.permissions.granted" : "appSettings.permissions.notGranted")}</StatusText>
              </span>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void check(action)}>{t("appSettings.permissions.openSettings")}</Button>
            </li>
          ))}
        </ul>
      )}
      {error && <Banner tone="danger">{error}</Banner>}
    </SettingsCard>
  );
}
