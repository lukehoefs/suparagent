"use client";

// The rooms this agent is a member of, each with the Hold switch (PATCH /rooms/{id}/members/{agent})
// and a link to open the room. Holding keeps the agent in the room but stops it answering there
// until it is resumed; adding or removing members stays in the room's own settings. The rooms come
// from the client cache at once and are read again; Hold says what it did in a toast.
import Link from "next/link";
import { Users } from "lucide-react";
import { useId, useState } from "react";
import type { Agent } from "@/lib/api";
import { agentRooms } from "@/lib/agent-automation";
import { pluralForm } from "@/lib/blueprint-browse";
import { collaboration, type Room } from "@/lib/collaboration";
import { LIST_IN, listIndex } from "@/lib/list-in";
import { roomHref } from "@/lib/rooms";
import { useSwr } from "@/lib/use-swr";
import { useT } from "@/lib/use-i18n";
import { Banner } from "@/components/ui/Banner";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusText } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Surface";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { LoadFailed, RowsSkeleton, SectionHeader, useCacheKey, useErrorText, useLocale } from "./shared";

export function AgentRoomsSection({ agent }: { agent: Agent }) {
  const t = useT();
  const headingId = useId();
  const errorText = useErrorText();
  const locale = useLocale();
  const toast = useToast();
  const read = useSwr<Room[]>(useCacheKey("/rooms"), () => collaboration.rooms());
  const rooms = read.data ?? null;
  const setRooms = read.mutate;
  const loadError = read.failed && read.data === undefined ? errorText(read.error) : null;
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<number | null>(null);

  const setHeld = (room: Room, held: boolean) => (current: Room[] | undefined) =>
    current?.map((item) => (item.id !== room.id ? item : {
      ...item,
      members: item.members.map((member) => (member.agent_id === agent.id ? { ...member, held } : member)),
    })) ?? current;

  // Shows the new state at once and goes back if the save fails.
  const hold = async (room: Room, held: boolean) => {
    setPending(room.id);
    setActionError(null);
    setRooms(setHeld(room, held));
    try {
      await collaboration.holdMember(room.id, agent.id, held);
      toast(t(held ? "agentSettings.toast.held" : "agentSettings.toast.unheld", { name: agent.name, room: room.name }), "success");
    } catch (err) {
      setRooms(setHeld(room, !held));
      setActionError(t("agentAutomation.rooms.holdFailed", { room: room.name, reason: errorText(err) }));
    } finally {
      setPending(null);
      void read.reload();
    }
  };

  const mine = rooms === null ? null : agentRooms(rooms, agent.id);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <SectionHeader
        id={headingId}
        title={t("agentAutomation.rooms.title", { name: agent.name })}
        subtitle={t("agentAutomation.rooms.subtitle", { name: agent.name })}
      />
      {actionError && <Banner tone="danger" onDismiss={() => setActionError(null)}>{actionError}</Banner>}
      {loadError && <LoadFailed message={loadError} onRetry={() => void read.reload()} />}
      {mine === null ? (
        !loadError && <RowsSkeleton kind="room" />
      ) : mine.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            icon={<Users size={22} />}
            title={t("agentAutomation.rooms.emptyTitle", { name: agent.name })}
            description={t("agentAutomation.rooms.emptyBody", { name: agent.name })}
          />
        </Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {mine.map(({ room, held }, index) => (
              <li key={room.id} className={`flex items-center gap-3 px-4 py-3 ${LIST_IN}`} style={listIndex(index)}>
                <div className="min-w-0 flex-1">
                  <Link href={roomHref(room.id)} className="block truncate text-label font-medium text-ink underline-offset-2 hover:underline">
                    {room.name}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted">
                    <StatusText status={held ? "idle" : "done"}>
                      {held ? t("agentAutomation.rooms.held") : t("agentAutomation.rooms.taking")}
                    </StatusText>
                    <span>{t(`agentAutomation.rooms.members.${pluralForm(locale, room.members.length)}`, { n: room.members.length })}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span aria-hidden="true" className="text-small text-muted">{t("agentAutomation.rooms.hold")}</span>
                  <Switch
                    checked={held}
                    disabled={pending !== null}
                    onChange={(next) => void hold(room, next)}
                    label={t("agentAutomation.rooms.holdLabel", { name: agent.name, room: room.name })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
