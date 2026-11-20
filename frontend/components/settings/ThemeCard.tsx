"use client";

import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useT } from "@/lib/use-i18n";
import { Applies } from "./Applies";
import { SavedConfirmation, useSavedConfirmation } from "./SavedConfirmation";
import { SettingsCard } from "./SettingsCard";

// System, Light or Dark, saved in this browser and applied at once. On You > Profile (where the
// settings search finds it, #setting-general-appearance) and at the top of Appearance, where people
// look for dark mode, as "Theme" (the page itself is called Appearance). On a phone the three
// choices fill the card's width.
export function ThemeCard({ title }: { title?: string }) {
  const t = useT();
  const confirmation = useSavedConfirmation();
  return (
    <SettingsCard
      title={title ?? t("appSettings.general.appearance")}
      description={t("appSettings.general.appearanceHelp")}
      action={<ThemeToggle className="max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center" onChange={() => confirmation.showSaved("theme")} />}
      meta={<><Applies when="now" /><SavedConfirmation visible={confirmation.saved.has("theme")} /></>}
    />
  );
}
