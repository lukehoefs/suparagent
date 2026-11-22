"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/use-i18n";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

// Same base as lib/api.ts; the export is a ZIP, which request() cannot read.
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export function HistoryExport() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function exportHistory() {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`${API_BASE}/history/export`, { credentials: "include" });
      if (!res.ok) {
        let message: string | null = null;
        try {
          const detail = (await res.json())?.detail;
          if (typeof detail?.message === "string") message = detail.message;
          else if (typeof detail === "string") message = detail;
        } catch { /* not JSON */ }
        throw new Error(message ?? "");
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `suparagent-history-${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      toast(t("privacy.history.saved"));
    } catch (err) {
      setError(err instanceof Error && err.message ? t("privacy.history.failed", { reason: err.message }) : t("privacy.history.failedPlain"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsCard
      title={t("privacy.history.title")}
      description={t("privacy.history.body")}
      action={(
        <Button loading={busy} icon={<Download size={15} aria-hidden="true" />} data-setting-focus="setting-account-history" onClick={() => void exportHistory()}>
          {busy ? t("privacy.history.preparing") : t("privacy.history.export")}
        </Button>
      )}
    >
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </SettingsCard>
  );
}
