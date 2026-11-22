"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Database, ExternalLink, Globe, Layers, Monitor, Plus, RotateCw, Smartphone, Tablet, Trash2, Users } from "lucide-react";
import { api, type Agent, type ClientsResponse, type ClientSystem, type ClientSystemHost, type ClientSystemStatus, type PortalClient } from "@/lib/api";
import { CLIENT_SWATCHES, swatchFor } from "@/lib/client-swatches";
import { cn } from "@/lib/cn";
import { LIST_IN, listIndex } from "@/lib/list-in";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Textarea } from "@/components/ui/Input";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";

type Device = "desktop" | "tablet" | "phone";
const DEVICES: { id: Device; label: string; width: string; icon: typeof Monitor }[] = [
  { id: "desktop", label: "Desktop", width: "100%", icon: Monitor },
  { id: "tablet", label: "Tablet", width: "820px", icon: Tablet },
  { id: "phone", label: "Phone", width: "390px", icon: Smartphone },
];

const HOSTS: { id: ClientSystemHost; label: string }[] = [
  { id: "vercel", label: "Vercel" },
  { id: "railway", label: "Railway" },
  { id: "coolify", label: "Coolify" },
  { id: "easypanel", label: "Easypanel" },
  { id: "other", label: "Other" },
];

const STATUS_META: Record<ClientSystemStatus, { label: string; dot: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  live: { label: "Live", dot: "bg-done", tone: "success" },
  needs_signin: { label: "Needs sign-in", dot: "bg-waiting", tone: "warning" },
  not_found: { label: "Not found", dot: "bg-denied", tone: "danger" },
  on_hold: { label: "On hold", dot: "bg-faint", tone: "neutral" },
  duplicate: { label: "Duplicate", dot: "bg-faint", tone: "neutral" },
  unknown: { label: "Unchecked", dot: "bg-faint", tone: "neutral" },
};

const blank = (): PortalClient => {
  const id = Math.random().toString(16).slice(2, 14);
  return { id, name: "New client", portal_path: "/", contact: "", notes: "", agent_ids: [], color: swatchFor(id), systems: [], sites: [] };
};

const blankSystem = (): ClientSystem => ({
  id: Math.random().toString(16).slice(2, 14),
  name: "New system",
  url: "https://",
  host: "vercel",
  project_id: "",
  repo: "",
  notes: "",
  status: "unknown",
  http_status: null,
});

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

// Clients: who has a branded portal, which agents work for them, their systems & sites, and a live "client view" of that portal.
export function ClientsApp() {
  const [data, setData] = useState<ClientsResponse | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [draft, setDraft] = useState<PortalClient[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [checking, setChecking] = useState(false);
  const toast = useToast();

  useEffect(() => {
    api.getClients().then((res) => { setData(res); setDraft(res.clients); setSelected(res.clients[0]?.id ?? null); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load clients."));
    api.listAgents().then(setAgents).catch(() => setAgents([]));
  }, []);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(data?.clients ?? []), [draft, data]);
  const current = draft.find((c) => c.id === selected) ?? null;
  const patch = useCallback((id: string, change: Partial<PortalClient>) =>
    setDraft((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c))), []);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveClients(draft);
      setData(res);
      setDraft(res.clients);
      toast("Clients saved.");
    } catch (err) {
      setError(err instanceof Error ? `Not saved. ${err.message}` : "Not saved.");
    } finally {
      setSaving(false);
    }
  };

  const seed = async () => {
    setSeeding(true);
    setError(null);
    try {
      const res = await api.seedClients();
      setData(res);
      setDraft(res.clients);
      if (!selected && res.clients[0]) setSelected(res.clients[0].id);
      toast("Client inventory imported.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import inventory.");
    } finally {
      setSeeding(false);
    }
  };

  const checkStatus = async () => {
    setChecking(true);
    setError(null);
    try {
      if (dirty) {
        await api.saveClients(draft);
      }
      const res = await api.checkClientsStatus();
      setData(res);
      setDraft(res.clients);
      toast("System status checked.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check system status.");
    } finally {
      setChecking(false);
    }
  };

  const add = () => { const c = blank(); setDraft((list) => [...list, c]); setSelected(c.id); };
  const remove = (id: string) => {
    setDraft((list) => list.filter((c) => c.id !== id));
    setSelected((cur) => (cur === id ? draft.find((c) => c.id !== id)?.id ?? null : cur));
  };

  return <div className="flex min-h-dvh flex-col">
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
      <Link href="/chat/" className="text-sm text-muted hover:underline">← Chat</Link>
      <h1 className="text-sm font-semibold">Clients</h1>
      <div className="ml-auto flex items-center gap-2">
        <Button variant="ghost" size="sm" icon={<Database size={14} />} onClick={seed} loading={seeding}>
          Import inventory
        </Button>
        <Button variant="ghost" size="sm" icon={<Activity size={14} />} onClick={checkStatus} loading={checking}>
          Check status
        </Button>
        {dirty && <span className="text-xs text-muted">Unsaved changes</span>}
        <Button variant="primary" size="sm" onClick={save} loading={saving} disabled={!dirty}>Save</Button>
      </div>
    </header>
    {error && <div className="px-4 pt-3"><Banner tone="danger">{error}</Banner></div>}
    {!data && !error ? <div className="p-6"><SkeletonList /></div> : (
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_1fr]">
        <aside className="border-b border-line p-3 lg:border-b-0 lg:border-r">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">{draft.length} client{draft.length === 1 ? "" : "s"}</span>
            <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={add}>Add</Button>
          </div>
          <ul className="space-y-0.5">
            {draft.map((c, index) => {
              const sysCount = (c.systems?.length ?? 0) + (c.sites?.length ?? 0);
              return (
                <li key={c.id} className={LIST_IN} style={listIndex(index)}>
                  <button type="button" onClick={() => setSelected(c.id)}
                    className={cn("press flex w-full items-center gap-2.5 rounded-field px-2 py-1.5 text-left text-sm", c.id === selected ? "bg-hover font-medium" : "hover:bg-hover/60")}>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md text-2xs font-semibold text-white" style={{ background: c.color }}>{initials(c.name)}</span>
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {sysCount > 0 ? (
                      <span className="text-xs text-muted" title={`${c.systems?.length ?? 0} systems, ${c.sites?.length ?? 0} sites`}>{sysCount}</span>
                    ) : c.agent_ids.length > 0 ? (
                      <span className="text-xs text-muted">{c.agent_ids.length}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
        <main className="min-w-0">
          {!current ? (
            <div className="p-10"><EmptyState icon={<Users size={20} />} title="No client selected"
              description="Import your client inventory or add a client to manage their systems, sites, agents and branded portal."
              action={<div className="flex gap-2">
                <Button variant="primary" icon={<Database size={14} />} onClick={seed} loading={seeding}>Import inventory</Button>
                <Button variant="ghost" icon={<Plus size={14} />} onClick={add}>Add a client</Button>
              </div>} /></div>
          ) : (
            <ClientDetail key={current.id} client={current} agents={agents} origins={data!}
              onChange={(change) => patch(current.id, change)} onRemove={() => remove(current.id)} />
          )}
        </main>
      </div>
    )}
  </div>;
}

function ClientDetail({ client, agents, origins, onChange, onRemove }: {
  client: PortalClient; agents: Agent[]; origins: ClientsResponse;
  onChange: (change: Partial<PortalClient>) => void; onRemove: () => void;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<"systems" | "view" | "details">("systems");
  const path = client.portal_path.startsWith("/") ? client.portal_path : "/";
  const previewUrl = `${origins.preview_origin}${path}`;
  const portalUrl = `${origins.portal_origin}${path}`;
  const width = DEVICES.find((d) => d.id === device)!.width;
  const systems = client.systems ?? [];
  const sites = client.sites ?? [];

  const toggleAgent = (id: number) =>
    onChange({ agent_ids: client.agent_ids.includes(id) ? client.agent_ids.filter((a) => a !== id) : [...client.agent_ids, id] });

  const updateSystem = (kind: "systems" | "sites", itemId: string, change: Partial<ClientSystem>) => {
    const list = kind === "systems" ? systems : sites;
    onChange({ [kind]: list.map((item) => (item.id === itemId ? { ...item, ...change } : item)) });
  };

  const addSystem = (kind: "systems" | "sites") => {
    const list = kind === "systems" ? systems : sites;
    const item = { ...blankSystem(), name: kind === "systems" ? "New system" : "New site" };
    onChange({ [kind]: [...list, item] });
  };

  const removeSystem = (kind: "systems" | "sites", itemId: string) => {
    const list = kind === "systems" ? systems : sites;
    onChange({ [kind]: list.filter((item) => item.id !== itemId) });
  };

  return <div className="flex h-full flex-col">
    <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
      <span className="flex size-9 items-center justify-center rounded-lg text-sm font-semibold text-white shadow-sm" style={{ background: client.color }}>{initials(client.name)}</span>
      <div className="min-w-0">
        <h2 className="truncate text-base font-semibold">{client.name}</h2>
        <p className="truncate text-xs text-muted">{portalUrl}</p>
      </div>
      <div className="ml-auto inline-flex rounded-field border border-line p-0.5 text-sm" role="tablist">
        {([
          { id: "systems", label: `Systems & sites (${systems.length + sites.length})` },
          { id: "view", label: "Client view" },
          { id: "details", label: "Details" },
        ] as const).map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cn("rounded-lg px-3 py-1 transition-colors duration-(--dur-fast)", tab === id ? "bg-ink text-surface" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
    </div>

    {tab === "systems" ? (
      <div className="mx-auto w-full max-w-4xl space-y-6 px-5 py-6">
        <SystemSection
          title="Systems"
          subtitle="CRMs, dashboards, portals and internal apps connected to this client’s agents."
          icon={<Layers size={16} />}
          items={systems}
          onAdd={() => addSystem("systems")}
          onUpdate={(id, change) => updateSystem("systems", id, change)}
          onRemove={(id) => removeSystem("systems", id)}
        />
        <SystemSection
          title="Marketing sites"
          subtitle="Public websites monitored for uptime and deployment status (read-only)."
          icon={<Globe size={16} />}
          items={sites}
          onAdd={() => addSystem("sites")}
          onUpdate={(id, change) => updateSystem("sites", id, change)}
          onRemove={(id) => removeSystem("sites", id)}
        />
      </div>
    ) : tab === "view" ? (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5">
          <Badge tone="neutral">Signed in as the preview account</Badge>
          <div className="ml-auto inline-flex rounded-field border border-line p-0.5">
            {DEVICES.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" title={label} aria-label={label} aria-pressed={device === id} onClick={() => setDevice(id)}
                className={cn("rounded-lg p-1.5 transition-colors duration-(--dur-fast)", device === id ? "bg-hover text-ink" : "text-muted hover:text-ink")}>
                <Icon size={15} />
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon={<RotateCw size={14} />} onClick={() => setReload((n) => n + 1)}>Refresh</Button>
          <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent-text hover:underline">
            Open portal <ExternalLink size={13} />
          </a>
        </div>
        <div className="min-h-0 flex-1 bg-inset/60 p-4">
          <div className="mx-auto flex h-full min-h-[560px] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-2 transition-[max-width] duration-(--dur-base) ease-(--ease-ui)" style={{ maxWidth: width }}>
            <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-line px-3">
              <span className="size-2.5 rounded-full bg-line-strong" /><span className="size-2.5 rounded-full bg-line-strong" /><span className="size-2.5 rounded-full bg-line-strong" />
              <span className="mx-auto truncate rounded-md bg-inset px-3 py-0.5 text-2xs text-muted">{portalUrl.replace("https://", "")}</span>
            </div>
            <iframe key={`${previewUrl}-${reload}`} src={previewUrl} title={`${client.name} portal (client view)`}
              className="min-h-0 w-full flex-1 bg-surface" referrerPolicy="no-referrer" />
          </div>
        </div>
        <p className="px-5 pb-3 text-xs text-muted">
          The client view frames {origins.preview_origin.replace("https://", "")}, which keeps its own sign-in. Sign in there once with a
          preview account that has this client&apos;s role (a guest or member in their workspace), and the view shows exactly what they see.
        </p>
      </div>
    ) : (
      <div className="mx-auto w-full max-w-2xl space-y-5 px-5 py-6">
        <label className="block space-y-1.5"><span className="text-sm font-medium">Name</span>
          <Input value={client.name} maxLength={120} onChange={(e) => onChange({ name: e.target.value })} /></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Portal workspace path</span>
          <Input value={client.portal_path} maxLength={300} placeholder="/w/acme" onChange={(e) => onChange({ portal_path: e.target.value })} />
          <span className="block text-xs text-muted">The part after portal.lthops.tech, or paste the full portal address.</span></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Main contact</span>
          <Input value={client.contact} maxLength={200} placeholder="Name, email" onChange={(e) => onChange({ contact: e.target.value })} /></label>
        <div className="space-y-1.5"><span className="text-sm font-medium">Colour</span>
          <div className="flex flex-wrap gap-2">{CLIENT_SWATCHES.map((s) => (
            <button key={s} type="button" aria-label={`Colour ${s}`} aria-pressed={client.color === s} onClick={() => onChange({ color: s })}
              className={cn("size-6 rounded-full ring-offset-2 ring-offset-surface transition", client.color === s && "ring-2 ring-ink")} style={{ background: s }} />
          ))}</div></div>
        <div className="space-y-1.5"><span className="text-sm font-medium">Agents working for this client</span>
          {agents.length === 0 ? <p className="text-sm text-muted">No agents yet.</p> : (
            <div className="flex flex-wrap gap-1.5">{agents.map((a) => {
              const on = client.agent_ids.includes(a.id);
              return <button key={a.id} type="button" aria-pressed={on} onClick={() => toggleAgent(a.id)}
                className={cn("rounded-full border px-3 py-1 text-sm transition-colors", on ? "border-ink bg-ink text-surface" : "border-line hover:bg-hover")}>{a.name}</button>;
            })}</div>
          )}</div>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Notes</span>
          <Textarea rows={5} value={client.notes} maxLength={4000} onChange={(e) => onChange({ notes: e.target.value })} /></label>
        <div className="flex justify-between border-t border-line pt-4">
          <Button variant="danger" size="sm" icon={<Trash2 size={14} />} onClick={onRemove}>Remove client</Button>
          <span className="self-center text-xs text-muted">Removing only takes them off this list; their portal workspace stays.</span>
        </div>
      </div>
    )}
  </div>;
}

function SystemSection({ title, subtitle, icon, items, onAdd, onUpdate, onRemove }: {
  title: string; subtitle: string; icon: React.ReactNode; items: ClientSystem[];
  onAdd: () => void; onUpdate: (id: string, change: Partial<ClientSystem>) => void; onRemove: (id: string) => void;
}) {
  return <section className="space-y-3">
    <div className="flex items-center justify-between">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {icon}
          <span>{title}</span>
          <span className="text-xs font-normal text-muted">({items.length})</span>
        </div>
        <p className="text-xs text-muted">{subtitle}</p>
      </div>
      <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={onAdd}>Add</Button>
    </div>
    {items.length === 0 ? (
      <div className="rounded-card border border-line bg-surface px-4 py-6 text-center text-xs text-muted">
        None registered yet. Click Add or Import inventory in the top bar.
      </div>
    ) : (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((item) => {
          const meta = STATUS_META[item.status] ?? STATUS_META.unknown;
          return (
            <div key={item.id} className="flex flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <Input
                    value={item.name}
                    maxLength={120}
                    aria-label="System name"
                    onChange={(e) => onUpdate(item.id, { name: e.target.value })}
                    className="h-8 text-sm font-semibold"
                  />
                  <Badge tone={meta.tone}>
                    <span className={cn("mr-1.5 inline-block size-2 rounded-full", meta.dot)} />
                    {meta.label}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={item.url}
                    maxLength={500}
                    placeholder="https://app.example.com"
                    aria-label="System URL"
                    onChange={(e) => onUpdate(item.id, { url: e.target.value })}
                    className="h-8 flex-1 text-xs"
                  />
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-field border border-line px-2.5 text-xs text-accent-text hover:bg-hover"
                    >
                      Open <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={item.host}
                    aria-label="Host platform"
                    onChange={(e) => onUpdate(item.id, { host: e.target.value as ClientSystemHost })}
                    className="h-8 rounded-field border border-line bg-surface px-2 text-xs text-ink"
                  >
                    {HOSTS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
                  </select>
                  <select
                    value={item.status}
                    aria-label="System status"
                    onChange={(e) => onUpdate(item.id, { status: e.target.value as ClientSystemStatus })}
                    className="h-8 rounded-field border border-line bg-surface px-2 text-xs text-ink"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
                <span className="truncate font-mono text-2xs">{item.project_id || item.id}</span>
                <button type="button" onClick={() => onRemove(item.id)} className="text-muted hover:text-denied">
                  Remove
                </button>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </section>;
}
