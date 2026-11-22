"use client";

// Agent settings, Computer tab: which cloud computer the agent works on, with its screen, and
// linking or unlinking one. The computers themselves are added and removed on the Computers page.
// The list is the Computers page's own (lib/computers-page.ts, one cache key), so either page
// shows what the other last read at once, and the screen is the same last picture.
import { useCallback, useId, useRef, useState } from "react";
import type { Agent } from "@/lib/api";
import { remoteComputersKey } from "@/lib/computers-page";
import {
  computerForAgent,
  COMPUTERS_HREF,
  freeComputers,
  listRemoteComputers,
  remoteComputersUnsupported,
  remoteFailureKey,
  replaceComputer,
  updateRemoteComputer,
  type RemoteComputer,
} from "@/lib/remote-computers";
import { useSwr } from "@/lib/use-swr";
import { useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { LinkButton } from "@/components/ui/LinkButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusText } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Surface";
import { ComputerScreen } from "./ComputerScreen";
import { RemoteStatusPill } from "./RemoteScreen";
import { useScreenPicture } from "./useScreenPicture";

// The linked computer: its screen on the left (on top on a phone), then its name, state and actions.
// Inset 6 px around the screen, so its corners sit concentric with the card's.
const LINKED_CARD = "flex flex-col gap-1 p-1.5 sm:flex-row sm:gap-2";
const THUMB = "w-full shrink-0 sm:w-52";

function LinkedComputer({ computer, agentName, busy, onUnlink }: { computer: RemoteComputer; agentName: string; busy: boolean; onUnlink: () => void }) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const screen = useScreenPicture({ source: "remote", id: computer.id, active: computer.state === "online", target: frame });
  return (
    <Card className={LINKED_CARD}>
      <div ref={frame} className={THUMB}>
        <ComputerScreen state={computer.state} screen={screen} label={t("computers.card.preview", { name: computer.name })} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-2 sm:py-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{computer.name}</p>
            <p className="truncate text-xs text-muted">{computer.connection_name}</p>
          </div>
          <RemoteStatusPill state={computer.state} />
        </div>
        {computer.human_control && <StatusText status="waiting">{t("computers.live.paused", { agent: agentName })}</StatusText>}
        <div className="mt-auto flex flex-wrap gap-2">
          <LinkButton href={COMPUTERS_HREF}>{t("computers.settings.open")}</LinkButton>
          <Button variant="ghost" loading={busy} onClick={onUnlink}>{t("computers.settings.unlink")}</Button>
        </div>
      </div>
    </Card>
  );
}

export function CloudComputerSection({ agent, onChanged }: { agent: Agent; onChanged: () => void }) {
  const t = useT();
  const headingId = useId();
  const { session } = useSession();
  // undefined while loading; null when this server has no cloud computers (an older one answers 404).
  const read = useSwr<RemoteComputer[] | null>(remoteComputersKey(session), async () => {
    try {
      return await listRemoteComputers();
    } catch (err) {
      if (remoteComputersUnsupported(err)) return null;
      throw err;
    }
  });
  const computers = read.data;
  const setComputers = read.mutate;
  const loadError = read.failed && computers === undefined ? t(remoteFailureKey(read.error, "computers.settings.loadFailed")) : null;
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = useCallback(async (computerId: number, agentId: number | null) => {
    setBusy(true);
    setError(null);
    try {
      const next = await updateRemoteComputer(computerId, { agent_id: agentId });
      setComputers((list) => (list ? replaceComputer(list, next) : list));
      setChoice("");
      onChanged();
    } catch (err) {
      setError(t(remoteFailureKey(err)));
    } finally {
      setBusy(false);
    }
  }, [onChanged, setComputers, t]);

  if (computers === null) return null;

  const linked = computers ? computerForAgent(computers, agent.id) : null;
  const free = computers ? freeComputers(computers) : [];

  let body;
  if (computers === undefined) {
    body = loadError
      ? <Banner tone="danger" action={<Button size="sm" onClick={() => void read.reload()}>{t("computers.retry")}</Button>}>{loadError}</Banner>
      : (
        <Card aria-hidden="true" className={LINKED_CARD} data-skeleton="">
          <Skeleton className={`${THUMB} aspect-[16/10] rounded-lg`} />
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-2 sm:py-2.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="mt-auto h-control w-36 rounded-field" />
          </div>
        </Card>
      );
  } else if (linked) {
    body = (
      <LinkedComputer
        computer={linked}
        agentName={agent.name}
        busy={busy}
        onUnlink={() => void link(linked.id, null)}
      />
    );
  } else if (free.length > 0) {
    body = (
      <div className="flex flex-col gap-2">
        <p className="text-small text-muted">{t("computers.settings.none", { name: agent.name })}</p>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => { event.preventDefault(); if (choice) void link(Number(choice), agent.id); }}
        >
          <Select
            aria-label={t("computers.settings.choose")}
            value={choice}
            placeholder={t("computers.settings.choose")}
            onChange={(event) => setChoice(event.target.value)}
            options={free.map((computer) => ({ value: String(computer.id), label: computer.name }))}
            className="w-64 max-w-full"
            triggerClassName="h-control touch:h-touch"
          />
          <Button type="submit" disabled={!choice} loading={busy}>{t("computers.settings.link")}</Button>
        </form>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-small text-muted">{computers.length === 0 ? t("computers.settings.noneYet") : t("computers.settings.noFree")}</p>
        <LinkButton href={COMPUTERS_HREF}>{t("computers.settings.open")}</LinkButton>
      </div>
    );
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h3 id={headingId} className="text-body font-semibold text-ink">{t("computers.settings.cloudTitle")}</h3>
        <p className="mt-0.5 text-small text-muted">{t("computers.settings.cloudBody", { name: agent.name })}</p>
      </div>
      {error && <Banner tone="danger" onDismiss={() => setError(null)}>{error}</Banner>}
      {body}
    </section>
  );
}
