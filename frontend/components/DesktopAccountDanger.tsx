"use client";

import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { request } from "@/lib/api";
import { useT } from "@/lib/use-i18n";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";

type Kind = "reset" | "delete";

// The word typed to confirm is a code the backend checks (desktop_account.py), so it stays in
// English in every language; the sentences around it are translated.
const COPY: Record<Kind, { word: string; path: string; open: string; warning: string; anchor: string }> = {
  reset: { word: "RESET", path: "/desktop-account/reset-profile", open: "privacy.danger.resetOpen", warning: "privacy.danger.resetWarning", anchor: "setting-account-reset" },
  delete: { word: "DELETE", path: "/desktop-account/delete-account", open: "privacy.danger.deleteOpen", warning: "privacy.danger.deleteWarning", anchor: "setting-account-delete" },
};

// Explicit, typed confirmation for the two actions that erase local data. Sign-out never does. The
// opener is the deny style (danger text, no fill); the final button is the solid danger fill.
export function DesktopAccountDanger({ kind, onDone }: { kind: Kind; onDone: () => void }) {
  const t = useT();
  const copy = COPY[kind];
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true); setError(null);
    try {
      await request(copy.path, { method: "POST", body: JSON.stringify({ confirm: copy.word }) });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? t("privacy.danger.failed", { reason: err.message }) : t("privacy.danger.failedPlain"));
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button variant="deny" icon={<AlertTriangle size={15} aria-hidden="true" />} data-setting-focus={copy.anchor} onClick={() => setOpen(true)}>
        {t(copy.open)}
      </Button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-3 rounded-field border border-danger/40 bg-danger-bg/40 p-4">
      <Banner tone="warning">{t(copy.warning)}</Banner>
      <Field label={t("privacy.danger.typeToConfirm", { word: copy.word })} className="max-w-[480px]">
        {(props) => <Input {...props} autoComplete="off" spellCheck={false} value={typed} disabled={busy} onChange={event => setTyped(event.target.value)} />}
      </Field>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={busy} disabled={busy || typed !== copy.word} onClick={() => void run()}>{busy ? t("privacy.danger.wait") : t(copy.open)}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { setOpen(false); setTyped(""); setError(null); }}>{t("common.cancel")}</Button>
      </div>
    </div>
  );
}
