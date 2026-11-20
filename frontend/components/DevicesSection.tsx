"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { API_BASE, ApiError } from "@/lib/api";
import { appPairLink, appServerOrigin } from "@/lib/app-link";
import { auth } from "@/lib/auth";
import { encodeQr, qrSvgPath } from "@/lib/qr";
import { codeAccess, deviceAccess, PAIRING_CHOICES, type PairingScope } from "@/lib/access-label";
import type { Device, PairingCode } from "@/lib/session";
import { useT } from "@/lib/use-i18n";
import { useSession } from "./AuthGate";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field, Input, Select } from "@/components/ui/Input";
import { Banner } from "@/components/ui/Banner";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";

// Where a link goes in a sentence that names it, so a translation can put it anywhere.
const LINK_MARK = "\u0000";

function when(iso: string): string {
  return new Date(iso).toLocaleString();
}

// A sentence with one link-like value in it (the pairing address), set in mono and free to break.
function WithLink({ text, value }: { text: string; value: ReactNode }) {
  const at = text.indexOf(LINK_MARK);
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<span className="break-all font-mono text-small">{value}</span>{text.slice(at + LINK_MARK.length)}</>;
}

function QrCode({ text, label, testId = "pairing-qr" }: { text: string; label: string; testId?: string }) {
  const qr = useMemo(() => {
    const matrix = encodeQr(text);
    return matrix ? qrSvgPath(matrix) : null;
  }, [text]);
  if (!qr) return null;
  return (
    // White and black in both themes: a scanner reads dark modules on a light ground.
    <svg role="img" aria-label={label} viewBox={`0 0 ${qr.size} ${qr.size}`} width={192} height={192}
      shapeRendering="crispEdges" className="rounded-inner bg-white" data-testid={testId}>
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}

function OpenCode({ code, onDone }: { code: PairingCode; onDone: () => void }) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.round((new Date(code.expires_at).getTime() - now) / 1000));
  const link = `${window.location.origin}/pair#code=${encodeURIComponent(code.display_code)}`;
  const appLink = appPairLink(appServerOrigin(window.location.origin, API_BASE), code.display_code);
  return (
    <div className="flex flex-col gap-3 rounded-field bg-inset p-4" aria-live="polite">
      {left > 0 ? (
        <>
          <p className="text-body text-ink"><WithLink text={t("privacy.devices.scanOrOpen", { link: LINK_MARK })} value={link} /></p>
          <div className="flex flex-wrap items-center gap-4">
            <QrCode text={link} label={t("privacy.devices.qr")} />
            <div>
              <p className="font-mono text-heading tracking-widest text-ink tabular-nums" data-testid="pairing-code">{code.display_code}</p>
              <p className="text-small text-muted tabular-nums">
                {t("privacy.devices.codeMeta", { access: codeAccess(code.scope), time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}
              </p>
            </div>
          </div>
          {code.scope !== "admin" ? (
            <div className="flex flex-col gap-2" data-testid="app-pairing">
              <p className="text-body text-ink"><WithLink text={t("privacy.devices.appScanOrOpen", { link: LINK_MARK })} value={appLink} /></p>
              <QrCode text={appLink} label={t("privacy.devices.appQr")} testId="app-pairing-qr" />
            </div>
          ) : (
            <p className="text-small text-muted">{t("privacy.devices.appNoFullAccess")}</p>
          )}
        </>
      ) : (
        <p className="text-body text-muted">{t("privacy.devices.expired")}</p>
      )}
      <div><Button type="button" onClick={onDone}>{t("privacy.devices.done")}</Button></div>
    </div>
  );
}

// Signed-in browsers and paired devices: pair a new one, see and revoke them (docs/AUTH.md). Signing
// this browser out and revoking a device both ask first (deny on the first step, the solid danger
// button in the dialog).
export function DevicesSection() {
  const t = useT();
  const toast = useToast();
  const { session } = useSession();
  const router = useRouter();
  const scopeId = useId();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<PairingScope>("chat");
  const [label, setLabel] = useState("");
  const [code, setCode] = useState<PairingCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<Device | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const admin = session !== null && session.kind !== "desktop" && session.scopes.includes("admin");

  const failed = useCallback((key: string, err: unknown) => (
    err instanceof ApiError ? t(key, { reason: err.message }) : t(`${key}Plain`)
  ), [t]);

  const load = useCallback(async () => {
    try {
      setDevices(await auth.devices());
      setError(null);
    } catch (err) {
      setError(failed("privacy.devices.loadFailed", err));
    }
  }, [failed]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (admin) void load();
  }, [admin, load]);

  if (!session || session.kind === "desktop") return null;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      setCode(await auth.createPairingCode(scope, label));
      setLabel("");
    } catch (err) {
      setError(failed("privacy.devices.createFailed", err));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (device: Device) => {
    setRevoking(null);
    setBusy(true);
    try {
      await auth.revokeDevice(device.id);
      if (device.current) {
        router.replace("/login/");
        return;
      }
      toast(t("privacy.devices.revoked", { name: device.label }));
      await load();
    } catch (err) {
      setError(failed("privacy.devices.revokeFailed", err));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try { await auth.logout(); } finally { router.replace("/login/"); }
  };

  const who = session.kind === "loopback"
    ? t("privacy.devices.loopback")
    : t("privacy.devices.signedInAs", { name: session.label ?? t("privacy.devices.thisBrowser"), access: deviceAccess(session.scopes) });

  return (
    <SettingsCard
      title={t("privacy.devices.title")}
      description={who}
      action={session.kind === "browser" ? <Button variant="deny" onClick={() => setSigningOut(true)}>{t("privacy.signOut")}</Button> : undefined}
    >
      {error && <Banner tone="danger" onDismiss={() => setError(null)}>{error}</Banner>}
      {admin ? (
        <>
          {code ? (
            <OpenCode code={code} onDone={() => { setCode(null); void load(); }} />
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-body text-muted">{t("privacy.devices.pairIntro")}</p>
              <div className="grid max-w-[480px] gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={scopeId} className="text-label font-medium text-ink">{t("privacy.devices.access")}</label>
                  <Select id={scopeId} className="h-control py-0 touch:h-touch" value={scope} onChange={(e) => setScope(e.target.value as PairingScope)}>
                    {PAIRING_CHOICES.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                  </Select>
                </div>
                <Field label={t("privacy.devices.name")}>
                  {(props) => <Input {...props} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("privacy.devices.namePlaceholder")} maxLength={80} />}
                </Field>
              </div>
              <div><Button type="button" onClick={create} loading={busy} disabled={busy}>{t("privacy.devices.create")}</Button></div>
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h4 className="text-label font-medium text-ink">{t("privacy.devices.signedIn")}</h4>
            {devices === null ? <SkeletonList rows={3} /> : devices.length === 0 ? (
              <EmptyState title={t("privacy.devices.emptyTitle")} description={t("privacy.devices.emptyBody")} className="py-6" />
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {devices.map((device) => (
                  <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-testid="device-row">
                    <div className="min-w-0 flex-[1_1_16rem]">
                      <p className="flex min-w-0 items-center gap-2 text-body font-medium text-ink">
                        <span className="truncate">{device.label}</span>
                        {device.current && <Badge>{t("privacy.devices.thisBrowser")}</Badge>}
                      </p>
                      <p className="text-small text-muted">
                        {t("privacy.devices.meta", {
                          kind: t(device.kind === "browser" ? "privacy.devices.kindBrowser" : "privacy.devices.kindToken"),
                          access: deviceAccess(device.scopes), seen: when(device.last_seen_at), since: when(device.created_at),
                        })}
                      </p>
                    </div>
                    <Button type="button" variant="deny" disabled={busy} onClick={() => setRevoking(device)} aria-label={t("privacy.devices.revokeAria", { name: device.label })}>
                      {t("privacy.devices.revoke")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => { if (!open) setRevoking(null); }}
        title={revoking ? t("privacy.devices.revokeTitle", { name: revoking.label }) : ""}
        description={revoking?.current ? t("privacy.devices.revokeCurrentBody") : t("privacy.devices.revokeBody")}
        confirmLabel={t("privacy.devices.revoke")}
        cancelLabel={t("common.cancel")}
        danger
        onConfirm={() => { if (revoking) void revoke(revoking); }}
      />
      <ConfirmDialog
        open={signingOut}
        onOpenChange={setSigningOut}
        title={t("privacy.devices.signOutTitle")}
        description={t("privacy.devices.signOutBody")}
        confirmLabel={t("privacy.signOut")}
        cancelLabel={t("common.cancel")}
        danger
        onConfirm={() => { setSigningOut(false); void signOut(); }}
      />
    </SettingsCard>
  );
}
