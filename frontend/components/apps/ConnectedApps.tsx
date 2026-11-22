"use client";

// The Apps group under Connected (design: Apps.html): every Composio app with an account here, each
// with its status, and the MCP listings added from the marketplace, each with its pill. A card opens
// the app's or listing's details: what agents can do, its accounts or token, and its tools. Apps with
// no account yet are in the marketplace below.
import { KeyRound } from "lucide-react";
import type { CSSProperties } from "react";
import { canConnect, type CatalogApp } from "@/lib/apps-catalog";
import { appStatus, cardNameKey, listingKey, type MarketListing, type Problem } from "@/lib/apps-page";
import { accountsOf } from "@/lib/connected-apps";
import { useT } from "@/lib/use-i18n";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Surface";
import { ListingCard } from "./ListingCard";
import { APP_GRID, AppIcon, ProblemBanner, SectionHeading } from "./shared";
import type { Composio } from "./useComposio";

// One app as a card: the left part opens its details, the right part is its status or Connect.
// `name` is the card's own label when it is shorter than the app's (Calendar for Google Calendar);
// Connect's label keeps the full name.
export function AppCard({ app, name = app.name, composio, subtitle, alsoServer, onOpen, onOpenKey }: {
  app: CatalogApp;
  name?: string;
  composio: Composio;
  subtitle: string;
  // The custom server that seems to be this same app, named under the card so the double is seen.
  alsoServer?: string | null;
  onOpen: () => void;
  onOpenKey: () => void;
}) {
  const t = useT();
  const mine = accountsOf(composio.accounts ?? [], app.app);
  const status = appStatus(composio.configured, mine);
  const connecting = composio.busy === `connect:${app.app}`;
  return (
    <Card className="flex h-full items-center gap-3 p-3.5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-field text-left touch:min-h-11">
        <AppIcon app={{ icon: app.icon, name, app: app.app }} />
        <span className="flex min-w-0 flex-col">
          <span title={app.name} className="break-words text-body font-medium text-ink">{name}</span>
          <span title={subtitle} className="truncate text-small text-muted">{subtitle}</span>
          {alsoServer ? (
            <span className="mt-1 self-start rounded-pill bg-warning-bg px-2 py-0.5 text-small font-medium text-warning-on [overflow-wrap:anywhere]">
              {t("polishStates.apps.alsoServer", { name: alsoServer })}
            </span>
          ) : null}
        </span>
      </button>
      {status ? (
        <StatusPill status={status.status}>{t(status.key)}</StatusPill>
      ) : canConnect(app) ? (
        <Button
          loading={connecting}
          // Until the page knows whether a key is saved, Connect could ask for a key that is already there.
          disabled={composio.status === null || composio.busy !== null || composio.waiting !== null || (composio.configured && composio.accounts === null)}
          aria-label={t("apps.connected.connectAria", { name: app.name })}
          onClick={() => { if (!composio.configured) onOpenKey(); else void composio.connect(app); }}
        >
          {t("apps.connected.connect")}
        </Button>
      ) : null}
    </Card>
  );
}

export function ConnectedApps({ composio, cards, listings, loading, catalogProblem, onRetryCatalog, onOpen, onOpenListing, onOpenKey, alsoServer }: {
  composio: Composio;
  // The apps with an account here (lib/apps-page connectedAppCards).
  cards: CatalogApp[];
  // The MCP listings added from the marketplace (lib/apps-page addedListings).
  listings: MarketListing[];
  loading: boolean;
  // The unfiltered catalog, which holds the curated apps, could not be loaded.
  catalogProblem: Problem | null;
  onRetryCatalog: () => void;
  onOpen: (app: CatalogApp) => void;
  onOpenListing: (item: MarketListing) => void;
  onOpenKey: () => void;
  // App id to the custom server that seems to be the same app.
  alsoServer?: ReadonlyMap<string, string>;
}) {
  const t = useT();
  const keyButton = composio.status && composio.configured
    ? <Button variant="ghost" className="text-muted hover:text-ink" icon={<KeyRound size={15} aria-hidden="true" />} onClick={onOpenKey}>{t("apps.connected.keyButton")}</Button>
    : undefined;
  return (
    <section aria-labelledby="apps-connected" className="flex flex-col gap-3">
      <SectionHeading id="apps-connected" level={3} title={t("apps.title")} action={keyButton} />
      {composio.waiting && (
        <Banner action={<Button onClick={composio.stopWaiting}>{t("apps.connected.stopWaiting")}</Button>}>
          {t("apps.connected.waiting", { name: composio.waiting.name })}
        </Banner>
      )}
      {composio.problem && (
        <ProblemBanner
          problem={composio.problem}
          onDismiss={composio.accountsFailed || composio.statusFailed ? undefined : composio.dismiss}
          action={composio.statusFailed ? <Button onClick={() => void composio.reloadStatus()}>{t("apps.retry")}</Button>
            : composio.accountsFailed ? <Button onClick={() => void composio.loadAccounts()}>{t("apps.retry")}</Button> : undefined}
        />
      )}
      {catalogProblem && <ProblemBanner problem={catalogProblem} action={<Button onClick={onRetryCatalog}>{t("apps.retry")}</Button>} />}
      {composio.notice && <Banner onDismiss={composio.dismiss}>{t(composio.notice)}</Banner>}
      {composio.status && !composio.configured && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-field bg-accent-bg text-accent-text"><KeyRound size={17} /></span>
          <div className="min-w-[min(100%,14rem)] flex-1">
            <p className="font-medium text-ink">{t("apps.connected.noKeyTitle")}</p>
            <p className="mt-0.5 text-body text-muted">{t("apps.connected.noKeyBody")}</p>
          </div>
          <Button icon={<KeyRound size={15} aria-hidden="true" />} onClick={onOpenKey}>{t("apps.connected.addKey")}</Button>
        </Card>
      )}
      {loading ? (
        <div role="status" className={APP_GRID}>
          <span className="sr-only">{t("common.loading")}</span>
          {[0, 1, 2].map((key) => (
            <Card key={key} className="flex items-center gap-3 p-3.5">
              <Skeleton className="size-8 shrink-0 rounded-field" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5"><Skeleton className="h-4 w-24" /><Skeleton className="h-3.5 w-16" /></div>
              <Skeleton className="h-[22px] w-20 rounded-pill" />
            </Card>
          ))}
        </div>
      ) : cards.length + listings.length > 0 ? (
        <ul aria-label={t("apps.title")} className={APP_GRID}>
          {cards.map((app, index) => {
            const short = cardNameKey(app);
            return (
              <li key={app.app} className="min-w-0 animate-list-in" style={{ "--list-index": index } as CSSProperties}>
                <AppCard app={app} name={short ? t(short) : app.name} composio={composio} subtitle={t("apps.connected.provider")} alsoServer={alsoServer?.get(app.app)} onOpen={() => onOpen(app)} onOpenKey={onOpenKey} />
              </li>
            );
          })}
          {listings.map((item, index) => (
            <li key={listingKey(item)} className="min-w-0 animate-list-in" style={{ "--list-index": cards.length + index } as CSSProperties}>
              <ListingCard item={item} onOpen={() => onOpenListing(item)} />
            </li>
          ))}
        </ul>
      ) : composio.configured ? (
        // A key and nothing connected with it yet: the marketplace below is where an app is connected.
        <p className="rounded-card border border-dashed border-line-strong px-4 py-3 text-body text-muted">{t("apps.connectedSection.noApps")}</p>
      ) : null}
    </section>
  );
}
