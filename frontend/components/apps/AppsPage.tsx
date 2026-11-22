"use client";

// The Apps page (design: Apps.html), inside the app shell: what agents can connect to, in two
// sections. Connected: the Composio apps with an account and the MCP listings added from the
// marketplace (Apps), then the custom MCP servers with the three-step Add a server. Marketplace:
// everything not connected yet (the curated apps first, MCP listings never added, Composio's catalog).
// Owner and admin only, like every route it uses. The old /marketplace/ page redirects here
// (components/apps/MarketplaceRedirect.tsx).
import { LayoutGrid, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CatalogApp } from "@/lib/apps-catalog";
import {
  ADD_SERVER_PARAM, ADD_SERVER_VALUE, ALL_MARKET, addedListings, connectedAppCards, listingKey, marketListings, overlappingApp, serverLabel, serverQualifiers,
  type MarketFilter, type MarketListing,
} from "@/lib/apps-page";
import { appLabel } from "@/lib/connected-apps";
import { useT } from "@/lib/use-i18n";
import { useAppShell } from "@/components/shell/AppShell";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card } from "@/components/ui/Surface";
import { AddServerPanel } from "./AddServerPanel";
import { AppDialog } from "./AppDialog";
import { ComposioKeyDialog } from "./ComposioKeyDialog";
import { ConnectedApps } from "./ConnectedApps";
import { CustomServers } from "./CustomServers";
import { ListingDialog } from "./ListingDialog";
import { MarketplaceSection } from "./MarketplaceSection";
import { SectionHeading, useAgentOptions } from "./shared";
import { useCatalog } from "./useCatalog";
import { useComposio } from "./useComposio";
import { useCustomServers, useMarketplace } from "./useServers";

// Shows the whole Add a server panel, its top edge and padding included: the page scrolls only as
// far as it must (none when the panel already fits under the server cards), keeping the panel's
// 24 px scroll margin. A panel taller than the window lines up its top. Focus then goes to the
// heading without scrolling again.
function revealPanel(heading: HTMLHeadingElement | null) {
  heading?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  heading?.focus({ preventScroll: true });
}

function Header({ action }: { action?: ReactNode }) {
  const t = useT();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-h1 font-semibold tracking-[-0.02em] text-ink">{t("apps.title")}</h1>
        <p className="mt-1 text-body text-muted">{t("apps.subtitle")}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

export function AppsPage() {
  const t = useT();
  const { isAdmin } = useAppShell();
  return (
    // text-body: unsized text on the page is 14/21, as on the design's page (app names, card titles).
    // 32 px between the page's sections (design type-and-scales section 5).
    <div className="flex flex-col gap-8 px-4 pb-10 pt-5 text-body sm:px-8 sm:pt-7">
      {isAdmin ? <Apps /> : (
        <>
          <Header />
          <Card><EmptyState icon={<LayoutGrid size={24} />} title={t("apps.adminOnly.title")} description={t("apps.adminOnly.body")} /></Card>
        </>
      )}
    </div>
  );
}

function Apps() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const askedToAdd = params.get(ADD_SERVER_PARAM) === ADD_SERVER_VALUE;
  const [adding, setAdding] = useState(askedToAdd);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  // Focus goes back to the header's Add server when the panel closes.
  const addButton = useRef<HTMLButtonElement>(null);
  // Set when Add server is pressed: once the panel shows, it is scrolled to and focused.
  const reveal = useRef(askedToAdd);

  const composio = useComposio();
  const [filter, setFilter] = useState<MarketFilter>(ALL_MARKET);
  const catalog = useCatalog(filter, composio.keyTick);
  const market = useMarketplace();
  const servers = useCustomServers();
  const agents = useAgentOptions();
  const [openApp, setOpenApp] = useState<CatalogApp | null>(null);
  const [openListing, setOpenListing] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);

  const cards = useMemo(
    () => connectedAppCards(catalog.home?.apps ?? [], catalog.apps ?? [], composio.accounts, appLabel),
    [catalog.home, catalog.apps, composio.accounts],
  );
  const added = useMemo(() => addedListings(market.catalog, market.connections), [market.catalog, market.connections]);
  // The listing whose dialog is open, read from the current lists so it follows an install or update.
  const listing = useMemo(
    () => openListing ? marketListings(market.catalog, market.connections, ALL_MARKET).find((item) => listingKey(item) === openListing) ?? null : null,
    [openListing, market.catalog, market.connections],
  );
  const openListingDialog = useCallback((item: MarketListing) => setOpenListing(listingKey(item)), []);
  // Two servers given the same name are told apart by their address, and a server that seems to
  // be an app already connected above (a Gmail server beside the Gmail app) says so on both cards,
  // since agents then see the same service twice.
  const qualifiers = useMemo(() => serverQualifiers(servers.list ?? []), [servers.list]);
  const overlaps = useMemo(() => {
    const appFor = new Map<string, CatalogApp>();
    const serverFor = new Map<string, string>();
    for (const server of servers.list ?? []) {
      // Every card under Connected has an account here.
      const app = overlappingApp(server, cards);
      if (!app) continue;
      appFor.set(server.id, app);
      if (!serverFor.has(app.app)) serverFor.set(app.app, serverLabel(server.name, qualifiers.get(server.id)));
    }
    return { appFor, serverFor };
  }, [cards, servers.list, qualifiers]);
  // Without a key nothing can be connected, so only a saved key waits for its accounts (and for the
  // catalog that names them).
  const cardsLoading = composio.status === null
    ? !composio.statusFailed
    : composio.configured && ((catalog.home === null && catalog.homeProblem === null) || (composio.accounts === null && !composio.accountsFailed));

  useEffect(() => {
    if (!adding || !reveal.current) return;
    reveal.current = false;
    revealPanel(panelHeading.current);
  }, [adding]);

  const openAdd = useCallback(() => {
    if (adding) {
      revealPanel(panelHeading.current);
      return;
    }
    reveal.current = true;
    setAdding(true);
  }, [adding]);

  const closeAdd = useCallback(() => {
    setAdding(false);
    requestAnimationFrame(() => addButton.current?.focus());
    // Reloading the page should not open the panel again.
    if (askedToAdd) router.replace(pathname ?? "/apps/", { scroll: false });
  }, [askedToAdd, router, pathname]);

  return (
    <>
      {/* The page's own primary action, as on Agents and Tasks: with healthy servers showing no
          gradient of their own, it is the one on the page unless a card has something to fix. */}
      <Header action={<Button ref={addButton} variant="primary" icon={<Plus size={15} aria-hidden="true" />} onClick={openAdd}>{t("apps.addServer")}</Button>} />
      <section aria-labelledby="apps-connected-section" className="flex flex-col gap-6">
        <SectionHeading id="apps-connected-section" title={t("apps.connectedSection.title")} intro={t("apps.connectedSection.intro")} />
        <ConnectedApps
          composio={composio}
          cards={cards}
          listings={added}
          loading={cardsLoading}
          catalogProblem={catalog.homeProblem}
          onRetryCatalog={catalog.retry}
          onOpen={setOpenApp}
          onOpenListing={openListingDialog}
          onOpenKey={() => setKeyOpen(true)}
          alsoServer={overlaps.serverFor}
        />
        {/* Add a server opens after the server cards, as its own block above Marketplace (design:
            Apps.html); opening it scrolls just far enough to show the whole panel and focuses its
            heading, so it is in view however many servers there are. */}
        <CustomServers
          servers={servers}
          agents={agents}
          onAdd={openAdd}
          qualifiers={qualifiers}
          alsoApp={overlaps.appFor}
          addPanel={adding ? <AddServerPanel headingRef={panelHeading} servers={servers} agents={agents} onClose={closeAdd} /> : null}
        />
      </section>
      <MarketplaceSection
        filter={filter}
        onFilter={setFilter}
        catalog={catalog}
        market={market}
        composio={composio}
        exclude={cards}
        onOpenApp={setOpenApp}
        onOpenListing={openListingDialog}
        onOpenKey={() => setKeyOpen(true)}
      />
      {listing && <ListingDialog key={openListing} item={listing} agents={agents} market={market} onClose={() => setOpenListing(null)} />}
      {openApp && <AppDialog key={openApp.app} app={openApp} composio={composio} onOpenKey={() => { setOpenApp(null); setKeyOpen(true); }} onClose={() => setOpenApp(null)} />}
      {keyOpen && <ComposioKeyDialog composio={composio} onClose={() => setKeyOpen(false)} />}
    </>
  );
}
