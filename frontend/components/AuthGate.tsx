"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, isSignedOutError, request, setSignedOutHandler } from "@/lib/api";
import { auth } from "@/lib/auth";
import { SIGN_IN_URL } from "@/lib/paths";
import { migrateLegacyIdentity, type SessionInfo } from "@/lib/session";
import { needsSetupCheck, sameSession, sessionMemory, showAtOnce } from "@/lib/session-memory";
import { DesktopAccountLogin, type DesktopAccountStatus } from "./DesktopAccountLogin";
import { onboarding } from "@/lib/onboarding";
import { swr } from "@/lib/swr";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Spinner } from "./ui/Spinner";
import { LanguageSelect } from "@/components/settings/LanguageSelect";
import { useT } from "@/lib/use-i18n";

type SessionContextValue = {
  // null when the server could not say (unreachable, or the desktop app's page
  // opened outside its window): pages then show their own errors.
  session: SessionInfo | null;
  setUserId: (userId: string | null) => void;
};

const SessionContext = createContext<SessionContextValue>({ session: null, setUserId: () => {} });

export function useSession() {
  return useContext(SessionContext);
}

// Whether the workspace is still being set up (GET /onboarding). A server without onboarding, or a
// person it is not for, answers 403 or 404: no setup to wait for. Anything else is thrown.
async function setupPending(): Promise<boolean> {
  try {
    return (await onboarding.get()).status === "pending";
  } catch (err) {
    if (err instanceof ApiError && [403, 404].includes(err.status)) return false;
    throw err;
  }
}

// Renders its children once the browser is known to be signed in (or is the
// desktop app, or trusted on this machine); sends it to the sign-in page otherwise.
//
// The first page of a visit waits for the check, showing `fallback` (the frames pass their
// PageFallback; a spinner by default). After that the confirmed session is kept in memory (lib/session-memory.ts), so a move to another part of
// the app, which mounts a new gate, shows the page at once and checks the session again in the
// background. Moving between pages under one gate asks only the per-page setup question again.
// A 401 from any read still signs out (lib/api.ts calls the handler set here).
export function AuthGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  // Read once, when this gate mounts: whether the page may show before the server answers.
  const [warm] = useState(() => showAtOnce(sessionMemory.current(), pathname));
  const [ready, setReady] = useState(warm);
  const [session, setSession] = useState<SessionInfo | null>(() => (warm ? sessionMemory.current()?.session ?? null : null));
  const [account, setAccount] = useState<DesktopAccountStatus | null>(null);
  // What went wrong ("" when the error had no words of its own: the generic text is said).
  const [problem, setProblem] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [continueWithoutSetup, setContinueWithoutSetup] = useState(false);
  // The address now, for the session check that is still running when the person moves on.
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  // The address whose setup check is done or under way, so each address asks once.
  const checkedPath = useRef<string | null>(null);

  useEffect(() => {
    setSignedOutHandler(() => {
      swr.clear();
      const next = `${window.location.pathname}${window.location.search}`;
      if (SIGN_IN_URL) window.location.replace(`${SIGN_IN_URL}?next=${encodeURIComponent(next)}`);
      else router.replace(`/login/?next=${encodeURIComponent(next)}`);
    });
    return () => setSignedOutHandler(null);
  }, [router]);

  // The session: read when the gate mounts, and again on Try again. From a remembered session the
  // page is already showing, so this only refreshes it (and a failure that is not a sign-out leaves
  // the page as it is: its own reads say what is wrong). Otherwise the page waits for it and for the
  // setup check of the address it opens on.
  useEffect(() => {
    let cancelled = false;
    const background = warm && retry === 0;
    (async () => {
      try {
        const status = await auth.status();
        if (status.desktop) {
          const localAccount = await request<DesktopAccountStatus>("/desktop-account/status");
          if (cancelled) return;
          setAccount(localAccount);
          if (!localAccount.signed_in) {
            sessionMemory.forget();
            setReady(true);
            return;
          }
        }
        const current = await auth.session();
        let storage: Storage | null = null;
        try { storage = window.localStorage; } catch { /* storage blocked */ }
        const userId = storage ? await migrateLegacyIdentity(current, storage, auth.setIdentity) : current.user_id;
        if (cancelled) return;
        const confirmed: SessionInfo = { ...current, user_id: userId };
        sessionMemory.confirm(confirmed);
        setSession((previous) => (sameSession(previous, confirmed) ? previous : confirmed));
        if (background) return;
        const here = path.current;
        if (needsSetupCheck(confirmed, here, continueWithoutSetup)) {
          const pending = await setupPending();
          if (cancelled) return;
          sessionMemory.noteSetup(pending);
          if (pending) { router.replace("/onboarding/"); return; }
        }
        checkedPath.current = here;
      } catch (err) {
        if (isSignedOutError(err)) return; // the handler is already navigating
        if (!cancelled && !background) setProblem(err instanceof Error ? err.message : "");
        return;
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [warm, retry, continueWithoutSetup, router]);

  // Each address the page moves to asks the setup question once, in the background: the page shows
  // meanwhile, and a workspace still being set up moves to onboarding. A failed check changes
  // nothing here; the next address asks again.
  useEffect(() => {
    if (!ready || session === null || checkedPath.current === pathname) return;
    checkedPath.current = pathname;
    if (!needsSetupCheck(session, pathname, continueWithoutSetup)) return;
    let cancelled = false;
    let settled = false;
    setupPending()
      .then((pending) => {
        settled = true;
        sessionMemory.noteSetup(pending);
        if (!cancelled && pending) router.replace("/onboarding/");
      })
      .catch(() => {
        settled = true;
      });
    return () => {
      cancelled = true;
      // Stopped before it answered: the same address asks again.
      if (!settled && checkedPath.current === pathname) checkedPath.current = null;
    };
  }, [ready, session, pathname, continueWithoutSetup, router]);

  const setUserId = useCallback((userId: string | null) => {
    sessionMemory.setUserId(userId);
    setSession((previous) => (previous ? { ...previous, user_id: userId } : previous));
  }, []);
  const value = useMemo(() => ({ session, setUserId }), [session, setUserId]);

  if (problem !== null) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6">
        <div className="flex justify-end"><LanguageSelect compact /></div>
        <h1 className="text-title font-semibold">{t("auth.workspaceError")}</h1>
        <Banner tone="danger">{problem || t("auth.stateError")}</Banner>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => { setProblem(null); setReady(false); setRetry((n) => n + 1); }}>{t("auth.tryAgain")}</Button>
          {session && <Button variant="ghost" onClick={() => { setProblem(null); setContinueWithoutSetup(true); }}>{t("auth.continueWithoutSetup")}</Button>}
        </div>
      </main>
    );
  }
  if (!ready) return fallback ?? <div className="flex justify-center p-10 text-sm text-muted"><Spinner label={t("auth.loading")} /></div>;
  if (account && !account.signed_in) return <DesktopAccountLogin status={account} onSignedIn={() => { setReady(false); setRetry((n) => n + 1); }} />;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
