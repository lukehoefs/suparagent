// The colour theme: System, Light or Dark. No runtime imports, so node tests can load it.
//
// The page always carries a resolved `data-theme` ("light" or "dark") on <html>, set by
// THEME_INIT_SCRIPT before the first paint. The person's choice lives only in this
// browser's localStorage (a convenience, never server state), so every read and write is
// guarded: blocked storage means "system".

export type ThemeChoice = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_KEY = "od-theme";
export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

export function parseChoice(raw: unknown): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readChoice(storage: () => StorageLike): ThemeChoice {
  try {
    return parseChoice(storage().getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

// Returns false when the choice could not be remembered (the theme still applies now).
export function writeChoice(storage: () => StorageLike, choice: ThemeChoice): boolean {
  try {
    if (choice === "system") storage().removeItem(THEME_KEY);
    else storage().setItem(THEME_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

// The browser's and installed app's bar colour: the canvas (--bg-app) of each look. app/layout.tsx
// declares the pair by prefers-color-scheme; a fixed choice must win over the system's, or a person
// who picks Dark on a light system gets a light bar over a dark app.
export const THEME_COLOR: Record<ResolvedTheme, string> = { light: "#eef1f5", dark: "#0c0d10" };

type MetaLike = { getAttribute(name: string): string | null; setAttribute(name: string, value: string): void };
type DocumentLike = {
  documentElement: { dataset: Record<string, string | undefined>; style: { colorScheme: string } };
  querySelectorAll?: (selector: string) => ArrayLike<MetaLike>;
};

/** Every theme-color meta follows the choice: with a fixed one each says that look's colour; with
 *  "system" each says the colour of the look its media query stands for, as layout.tsx wrote them. */
export function syncThemeColor(doc: DocumentLike, choice: ThemeChoice, resolved: ResolvedTheme): void {
  if (typeof doc.querySelectorAll !== "function") return;
  const metas = doc.querySelectorAll('meta[name="theme-color"]');
  for (let i = 0; i < metas.length; i++) {
    const meta = metas[i];
    const media = meta.getAttribute("media") || "";
    const look: ResolvedTheme = choice === "system" ? (media.indexOf("dark") >= 0 ? "dark" : media.indexOf("light") >= 0 ? "light" : resolved) : resolved;
    meta.setAttribute("content", THEME_COLOR[look]);
  }
}

export function applyTheme(doc: DocumentLike, choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  const resolved = resolveTheme(choice, systemDark);
  doc.documentElement.dataset.theme = resolved;
  doc.documentElement.dataset.themeChoice = choice;
  doc.documentElement.style.colorScheme = resolved;
  syncThemeColor(doc, choice, resolved);
  return resolved;
}

// Runs inline in <head>, before first paint, so there is no flash of the wrong theme.
// Plain ES5 on purpose: it must keep working if nothing else loads. Must match the
// functions above (theme.test.mjs runs both against the same inputs).
// The theme-color metas come before it in <head> (Next writes the viewport first), so it sets them too.
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement,c="system",m=false;try{m=matchMedia("(prefers-color-scheme: dark)").matches}catch(e){}try{var v=localStorage.getItem("${THEME_KEY}");if(v==="light"||v==="dark")c=v}catch(e){}var r=c==="system"?(m?"dark":"light"):c;d.dataset.theme=r;d.dataset.themeChoice=c;d.style.colorScheme=r;try{var k={light:"${THEME_COLOR.light}",dark:"${THEME_COLOR.dark}"},ms=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<ms.length;i++){var a=ms[i].getAttribute("media")||"",l=c==="system"?(a.indexOf("dark")>=0?"dark":a.indexOf("light")>=0?"light":r):r;ms[i].setAttribute("content",k[l])}}catch(e){}})();`;
