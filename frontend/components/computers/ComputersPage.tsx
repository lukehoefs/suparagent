"use client";

// The Computers page (design: Computers.html), inside the app shell: every agent's cloud computer
// as a card, then the live view of the one you opened. Owner and admin only, like its routes.
// The list goes through the client cache (lib/computers-page.ts), so coming back to the page shows
// the last list and the last pictures at once while both are read again.
import { Monitor, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { COMPUTERS_EVERY_MS, computersPhase, remoteComputersKey } from "@/lib/computers-page";
import { LIST_IN, listIndex } from "@/lib/list-in";
import { scrollBehavior } from "@/lib/reduced-motion";
import {
  checkRemoteComputer,
  createChangeClock,
  deleteRemoteComputer,
  handBack,
  listRemoteComputers,
  remoteComputersUnsupported,
  remoteFailureKey,
  replaceComputer,
  MCP_SERVERS_HREF,
  takeControl,
  turnOnComputer,
  updateRemoteComputer,
  type RemoteComputer,
} from "@/lib/remote-computers";
import { swr } from "@/lib/swr";
import { useSwr } from "@/lib/use-swr";
import { useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { useAppShell } from "@/components/shell/AppShell";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/LinkButton";
import { Card } from "@/components/ui/Surface";
import { useToast } from "@/components/ui/Toast";
import { AddComputerDialog, EditComputerDialog } from "./ComputerDialogs";
import { ComputerCard, ComputerCardSkeleton } from "./ComputerCard";
import { LiveViewSection } from "./LiveViewSection";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-4";

export function ComputersPage() {
  const t = useT();
  const { isAdmin } = useAppShell();
  return (
    <div className="flex flex-col gap-6 px-4 pb-10 pt-5 sm:px-8 sm:pt-7">
      {isAdmin ? <Computers /> : (
        <>
          <Header />
          <Card><EmptyState icon={<Monitor size={24} strokeWidth={1.7} />} title={t("computers.adminOnly.title")} description={t("computers.adminOnly.body")} /></Card>
        </>
      )}
    </div>
  );
}

function Header({ action }: { action?: ReactNode }) {
  const t = useT();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-h1 text-ink">{t("computers.title")}</h1>
        <p className="mt-1 text-body text-muted">{t("computers.subtitle")}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

function Computers() {
  const t = useT();
  const toast = useToast();
  const { agents, refreshAgents } = useAppShell();
  const { session } = useSession();
  const key = remoteComputersKey(session);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  // The message key of the last failed change, so its banner can offer the way to fix it.
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ id: number; field: "agent" | "name" } | null>(null);
  const [removing, setRemoving] = useState<RemoteComputer | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const liveHeading = useRef<HTMLHeadingElement>(null);
  // Set by Open live view and Take control: once the section shows, it is scrolled to and focused.
  const reveal = useRef(false);
  // A list read that overlaps a change made here keeps what the change said: the read may carry the
  // state from before it. (A change's own answer goes in with mutate, which also drops older reads.)
  const [clock] = useState(createChangeClock);

  // The list, from the cache at once, then again every 30 s while the tab shows and when it shows
  // again. An older backend without these routes answers 404: null, "unsupported".
  const read = useSwr<RemoteComputer[] | null>(key, async () => {
    const stamp = clock.stamp();
    try {
      const list = await listRemoteComputers();
      return clock.current(stamp) ? list : swr.peek<RemoteComputer[] | null>(key)?.data ?? list;
    } catch (err) {
      if (remoteComputersUnsupported(err)) return null;
      throw err;
    }
  }, { refreshMs: COMPUTERS_EVERY_MS });
  const phase = computersPhase(read);
  const computers = read.data ?? null;
  const setComputers = read.mutate;
  // A failed refresh says so until it is dismissed or a read succeeds; the list on screen stays.
  const [dismissed, setDismissed] = useState<unknown>(null);
  const loadError = read.failed && read.error !== dismissed ? t(remoteFailureKey(read.error, "computers.loadFailed")) : null;

  const refresh = useCallback(() => swr.invalidate(key), [key]);

  const selected = computers?.find((computer) => computer.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected || !reveal.current) return;
    reveal.current = false;
    liveHeading.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    liveHeading.current?.focus({ preventScroll: true });
  }, [selected]);

  const put = useCallback((next: RemoteComputer) => setComputers((list) => (list ? replaceComputer(list, next) : list)), [setComputers]);

  const act = async (computer: RemoteComputer, work: () => Promise<RemoteComputer | void>, after?: (next: RemoteComputer | void) => void) => {
    setBusyId(computer.id);
    setActionError(null);
    try {
      const next = await clock.change(work);
      if (next) put(next);
      after?.(next);
    } catch (err) {
      setActionError(remoteFailureKey(err));
    } finally {
      setBusyId(null);
    }
  };

  const open = (computer: RemoteComputer) => {
    // Already open: nothing re-renders, so go to it now.
    if (selectedId === computer.id && liveHeading.current) {
      liveHeading.current.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      liveHeading.current.focus({ preventScroll: true });
      return;
    }
    reveal.current = true;
    setSelectedId(computer.id);
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const computer = removing;
    setRemoveBusy(true);
    try {
      await clock.change(() => deleteRemoteComputer(computer.id));
      setComputers((list) => list?.filter((item) => item.id !== computer.id) ?? list);
      if (selectedId === computer.id) setSelectedId(null);
      if (computer.agent_id !== null) refreshAgents();
      toast(t("computers.toast.removed", { name: computer.name }));
    } catch (err) {
      setActionError(remoteFailureKey(err));
    } finally {
      setRemoveBusy(false);
      setRemoving(null);
    }
  };

  const editingComputer = editing ? computers?.find((computer) => computer.id === editing.id) ?? null : null;
  const empty = phase === "ready" && computers !== null && computers.length === 0;
  const addButton = phase === "ready" && !empty
    ? <Button icon={<Plus size={15} strokeWidth={1.7} aria-hidden="true" />} onClick={() => setAdding(true)}>{t("computers.add")}</Button>
    : undefined;

  let content;
  if (phase === "loading") {
    content = (
      <div role="status" aria-busy="true" className={GRID}>
        <span className="sr-only">{t("computers.loading")}</span>
        {[0, 1, 2].map((item) => <ComputerCardSkeleton key={item} />)}
      </div>
    );
  } else if (phase === "unsupported") {
    content = <Card><EmptyState icon={<Monitor size={24} strokeWidth={1.7} />} title={t("computers.unsupported.title")} description={t("computers.unsupported.body")} /></Card>;
  } else if (phase === "failed") {
    content = null;
  } else if (empty) {
    content = (
      <Card>
        <EmptyState
          icon={<Monitor size={24} strokeWidth={1.7} />}
          title={t("computers.empty.title")}
          description={t("computers.empty.body")}
          action={<Button variant="primary" icon={<Plus size={15} strokeWidth={1.7} aria-hidden="true" />} onClick={() => setAdding(true)}>{t("computers.add")}</Button>}
        />
      </Card>
    );
  } else {
    content = (
      <ul aria-label={t("computers.list")} className={GRID}>
        {(computers ?? []).map((computer, index) => (
          <li key={computer.id} className={`min-w-0 ${LIST_IN}`} style={listIndex(index)}>
            <ComputerCard
              computer={computer}
              busy={busyId === computer.id}
              actions={{
                onOpen: () => open(computer),
                onTakeControl: () => void act(computer, () => takeControl(computer.id), () => open(computer)),
                onHandBack: () => void act(computer, () => handBack(computer.id)),
                onLink: () => setEditing({ id: computer.id, field: "agent" }),
                onUnlink: () => void act(computer, () => updateRemoteComputer(computer.id, { agent_id: null }), () => refreshAgents()),
                onRename: () => setEditing({ id: computer.id, field: "name" }),
                onCheck: () => void act(computer, () => checkRemoteComputer(computer.id)),
                onTurnOn: () => void act(computer, () => turnOnComputer(computer)),
                onRemove: () => setRemoving(computer),
              }}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <Header action={addButton} />
      {loadError && (
        <Banner tone="danger" onDismiss={phase === "ready" ? () => setDismissed(read.error) : undefined} action={<Button size="sm" onClick={() => void read.reload()}>{t("computers.retry")}</Button>}>
          {loadError}
        </Banner>
      )}
      {actionError && (
        <Banner
          tone="danger"
          onDismiss={() => setActionError(null)}
          action={actionError === "computers.error.serverNotTested" ? <LinkButton size="sm" href={MCP_SERVERS_HREF}>{t("computers.dialog.openServers")}</LinkButton> : undefined}
        >
          {t(actionError)}
        </Banner>
      )}
      {content}
      {selected && (
        <LiveViewSection
          key={selected.id}
          ref={liveHeading}
          computer={selected}
          change={clock.change}
          onChange={put}
          onRefresh={refresh}
          onClose={() => setSelectedId(null)}
        />
      )}

      {adding && computers && (
        <AddComputerDialog
          computers={computers}
          agents={agents}
          onClose={() => setAdding(false)}
          onAdded={(computer) => {
            clock.mark();
            setComputers((list) => [...(list ?? []), computer]);
            setAdding(false);
            if (computer.agent_id !== null) refreshAgents();
            toast(t("computers.toast.added", { name: computer.name }));
          }}
        />
      )}
      {editing && editingComputer && computers && (
        <EditComputerDialog
          computer={editingComputer}
          field={editing.field}
          computers={computers}
          agents={agents}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            clock.mark();
            put(next);
            setEditing(null);
            if (editing.field === "agent") refreshAgents();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(value) => { if (!value && !removeBusy) setRemoving(null); }}
        title={removing ? t("computers.remove.title", { name: removing.name }) : ""}
        description={t("computers.remove.body")}
        confirmLabel={t("computers.remove.confirm")}
        cancelLabel={t("common.cancel")}
        danger
        loading={removeBusy}
        onConfirm={() => void confirmRemove()}
      />
    </>
  );
}
