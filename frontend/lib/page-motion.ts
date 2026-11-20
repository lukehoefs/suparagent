// Which change of address eases the page in (components/shell/usePageIn.ts on AppShell's content
// slot). Every page of its own gets a key of its own; the Settings pages share one, because their
// frame (title, search, page list) stays on screen and only its page column eases in
// (components/settings/SettingsShell.tsx). A page an agent made is one address with an id
// (/custom/?id=…), so the id is part of its key. React-free so node tests load it.

export function pageMotionKey(pathname: string | null, customPageId: string | null = null): string {
  const path = (pathname ?? "").replace(/\/+$/, "") || "/";
  if (path === "/settings" || path.startsWith("/settings/")) return "/settings";
  if (path === "/custom") return `/custom?id=${customPageId ?? ""}`;
  return path;
}
