"use client";

// One MCP listing from the lukethomas catalog as a card: its logo, name, section and publisher
// (never its address: that is under Details in the listing's dialog), then a pill once it is added
// or Add while it is not. Under Connected it shows the copy added here; in the marketplace, a
// listing never added.
import { Plus } from "lucide-react";
import { listingBadge, sectionKey, type MarketListing } from "@/lib/apps-page";
import { useT } from "@/lib/use-i18n";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { Button } from "@/components/ui/Button";
import { StatusPill } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Surface";

export function ListingCard({ item, onOpen }: { item: MarketListing; onOpen: () => void }) {
  const t = useT();
  // A server added already, here or under the other section, is never offered as new.
  const badge = listingBadge(item);
  const facts = [t(item.section === "tested" ? "apps.market.testedShort" : "apps.market.community"), item.listing.publisher];
  return (
    <Card className="flex h-full items-center gap-3 p-3.5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-field text-left touch:min-h-11">
        <BrandIcon app={item.listing.slug} name={item.listing.name} url={item.listing.endpoint} size={32} />
        <span className="flex min-w-0 flex-col">
          <span className="break-words text-body font-medium text-ink">{item.listing.name}</span>
          {/* One line, cut with an ellipsis (a publisher's name can be long). */}
          <span title={facts.join(" · ")} className="truncate text-small text-muted">{facts.join(" · ")}</span>
        </span>
      </button>
      {badge ? (
        <StatusPill status={badge.status}>{t(badge.key, badge.section ? { section: t(sectionKey(badge.section)) } : undefined)}</StatusPill>
      ) : (
        <Button icon={<Plus size={15} aria-hidden="true" />} aria-label={t("apps.market.addAria", { name: item.listing.name })} onClick={onOpen}>{t("apps.market.add")}</Button>
      )}
    </Card>
  );
}
