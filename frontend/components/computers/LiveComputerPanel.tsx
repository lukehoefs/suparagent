"use client";

// The chat's "Live computer": the agent's cloud computer, watched live (or its last picture when the
// live view cannot be shown), its status, and Take control, which pauses the agent and turns the same
// view into control until you hand back. It is the body of the chat's one right-hand panel
// (components/shell/Inspector.tsx, the "Live computer" tab), which carries its title, switcher and
// close, beside the chat or as a sheet over it. `onControlChange` hears whether a person holds the
// computer, so the chat can still say so (and offer Hand back) once the panel is hidden. Folded to the
// panel's icon strip (InspectorCollapsed) the live stream pauses, and it opens again when it shows.
import Link from "next/link";
import { Info, Maximize2, Minimize2, Monitor } from "lucide-react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  checkRemoteComputer,
  computerForAgent,
  createChangeClock,
  handBack,
  listRemoteComputers,
  MCP_SERVERS_HREF,
  remoteComputersUnsupported,
  remoteFailureKey,
  takeControl,
  viewerMode,
  type ChangeClock,
  type RemoteComputer,
} from "@/lib/remote-computers";
import { useT } from "@/lib/use-i18n";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { InspectorCollapsed } from "@/components/shell/Inspector";
import { RemoteScreen, RemoteStatusPill } from "./RemoteScreen";
import { useFullscreen } from "./useFullscreen";
import { useRemoteViewer } from "./useRemoteViewer";
import { useScreenPicture } from "./useScreenPicture";

const LIST_EVERY_MS = 30_000;
const BODY = "flex flex-col gap-3.5";

export function LiveComputerPanel({
  agentId,
  computerId,
  agentName,
  onControlChange,
  className,
}: {
  agentId: number;
  // The computer as the agent list already knows it: its kept picture shows while its details load.
  computerId?: number | null;
  agentName: string;
  onControlChange?: (held: boolean) => void;
  className?: string;
}) {
  const t = useT();
  // undefined while loading; null when the agent has no cloud computer (or this server has none).
  const [computer, setComputer] = useState<RemoteComputer | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  // A list read that overlaps Take control or Hand back is dropped: it may carry the state from before.
  const [clock] = useState(createChangeClock);
  // Last frame first: the picture this page already holds of the computer (the screen cache), read
  // only from memory here, stands in for the screen skeleton until the computer's details arrive.
  const kept = useScreenPicture({ source: "remote", id: computerId ?? 0, active: false });
  const held = computer ? computer.human_control : null;
  const heard = useRef(onControlChange);
  useEffect(() => { heard.current = onControlChange; }, [onControlChange]);
  useEffect(() => { if (held !== null) heard.current?.(held); }, [held]);

  useEffect(() => {
    let alive = true;
    const read = () => {
      if (document.hidden) return;
      const stamp = clock.stamp();
      listRemoteComputers()
        .then((list) => { if (alive && clock.current(stamp)) { setComputer(computerForAgent(list, agentId)); setLoadFailed(false); } })
        .catch((err: unknown) => {
          if (!alive) return;
          if (remoteComputersUnsupported(err)) setComputer(null);
          else setLoadFailed(true);
        });
    };
    read();
    const timer = window.setInterval(read, LIST_EVERY_MS);
    document.addEventListener("visibilitychange", read);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", read); };
  }, [agentId, tick, clock]);

  // The agent's computer went away (or this server has none): say so, rather than an empty panel.
  if (computer === null) return <p className={cn("text-small text-muted", className)}>{t("liveComputer.none")}</p>;

  if (computer === undefined) {
    return (
      <div className={cn(BODY, className)}>
        {loadFailed ? (
          <Banner tone="danger" action={<Button size="sm" onClick={refresh}>{t("computers.retry")}</Button>}>{t("computers.panel.loadFailed")}</Banner>
        ) : (
          <div role="status" className="flex flex-col gap-3.5">
            <span className="sr-only">{t("computers.loading")}</span>
            {kept.url ? (
              // A local object URL from the screen cache, so next/image has nothing to optimise.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={kept.url} alt="" className="aspect-[16/10] w-full rounded-field border border-line bg-black object-contain" />
            ) : (
              <Skeleton className="aspect-[16/10] w-full rounded-field" />
            )}
            <Skeleton className="h-6 w-32 rounded-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        )}
      </div>
    );
  }

  return <Loaded key={computer.id} computer={computer} agentName={agentName} className={className} clock={clock} onChange={setComputer} onRefresh={refresh} />;
}

function Loaded({
  computer,
  agentName,
  className,
  clock,
  onChange,
  onRefresh,
}: {
  computer: RemoteComputer;
  agentName: string;
  className?: string;
  clock: ChangeClock;
  onChange: (computer: RemoteComputer) => void;
  onRefresh: () => void;
}) {
  const t = useT();
  const mode = viewerMode(computer);
  const inControl = mode === "control";
  const online = computer.state === "online";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Folded to the panel's icon strip, nobody sees the screen: let the stream go until it shows again.
  const collapsed = useContext(InspectorCollapsed);
  const viewer = useRemoteViewer({ computerId: computer.id, mode, enabled: computer.live_view && !collapsed, onControlLost: onRefresh });
  // Last frame first, then live: the picture kept from this computer's last view or read (the screen
  // cache) shows at once under "Connecting…", and fresh ones are read while the live view has none of
  // its own (connecting, dropped, or no live view at all) and the panel is not folded to its strip.
  // Offline, the placeholder says why instead.
  const screenPicture = useScreenPicture({ source: "remote", id: computer.id, active: online && !collapsed && viewer.status !== "live" });
  const picture = online ? screenPicture.url : null;
  const screen = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(screen);

  const run = async (work: () => Promise<RemoteComputer>) => {
    setBusy(true);
    setError(null);
    try { onChange(await clock.change(work)); }
    catch (err) { setError(t(remoteFailureKey(err))); }
    finally { setBusy(false); }
  };

  const label = inControl ? t("computers.live.canvasControl", { name: computer.name }) : t("computers.live.canvasWatching", { name: computer.name });
  const fullscreenButton = computer.live_view && !fullscreen.active
    ? <IconButton label={t("computers.live.fullscreen")} onClick={fullscreen.toggle}><Maximize2 size={16} strokeWidth={1.7} aria-hidden="true" /></IconButton>
    : null;

  return (
    <div className={cn(BODY, className)}>
      {/* data-fullscreen-overlay: laid over the page, so any frosted panel ever around it turns its blur
          off, which would otherwise hold this fixed layer inside the panel (the chat's live computer
          sheet is solid). */}
      <div ref={screen} data-fullscreen-overlay={fullscreen.overlay || undefined} className={cn("flex flex-col", fullscreen.active && "gap-2 bg-app p-3", fullscreen.overlay && "fixed inset-0 z-50")}>
        {fullscreen.active && (
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-label font-medium text-ink">{computer.name}</span>
            <IconButton label={t("computers.live.exitFullscreen")} onClick={fullscreen.exit}><Minimize2 size={16} strokeWidth={1.7} aria-hidden="true" /></IconButton>
          </div>
        )}
        <RemoteScreen
          computer={computer}
          viewer={viewer}
          interactive={inControl}
          label={label}
          picture={picture}
          className={fullscreen.active ? "min-h-0 flex-1" : "w-full"}
          style={fullscreen.active ? undefined : { aspectRatio: viewer.frame ? `${viewer.frame.width} / ${viewer.frame.height}` : "16 / 10" }}
        />
      </div>
      {/* Its state and name; full screen at the end of the row, never over the desktop's own corner. */}
      <div className="flex min-w-0 items-center gap-2">
        <RemoteStatusPill state={computer.state} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-right text-small text-muted" title={computer.name}>{computer.name}</span>
        {fullscreenButton}
      </div>
      {computer.state === "needs_key" && (
        <p className="text-small text-muted">
          {t("computers.card.needsKeyHint")}{" "}
          <Link href={MCP_SERVERS_HREF} className="text-accent-text underline underline-offset-2 hover:opacity-80">{t("computers.card.addKey")}</Link>
        </p>
      )}
      {computer.state === "offline" && (
        // -ml-3 cancels the ghost button's padding, so its label lines up with the pill and the note.
        <Button variant="ghost" className="-ml-3 self-start text-muted hover:text-ink" loading={busy} onClick={() => void run(() => checkRemoteComputer(computer.id))}>
          {t("computers.panel.checkAgain")}
        </Button>
      )}
      {error && <Banner tone="danger" onDismiss={() => setError(null)}>{error}</Banner>}
      {inControl ? (
        <>
          <Button icon={<Monitor size={15} strokeWidth={1.7} aria-hidden="true" />} loading={busy} onClick={() => void run(() => handBack(computer.id))}>
            {t("computers.live.handBack")}
          </Button>
          <p role="status" className="flex items-start gap-2 rounded-field bg-warning-bg px-3 py-2 text-small font-medium text-warning-on">
            <Info size={14} strokeWidth={1.7} aria-hidden="true" className="mt-0.5 shrink-0" />
            {t("computers.live.paused", { agent: agentName })}
          </p>
        </>
      ) : (
        <>
          <Button icon={<Monitor size={15} strokeWidth={1.7} aria-hidden="true" />} loading={busy} disabled={!computer.live_view} onClick={() => void run(() => takeControl(computer.id))}>
            {t("computers.card.takeControl")}
          </Button>
          <p className="text-small text-muted">{t("computers.panel.note", { agent: agentName })}</p>
        </>
      )}
    </div>
  );
}
