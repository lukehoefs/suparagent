import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { arrangeNav, EMPTY_UI_CONFIG, themeCss } from "./ui-config.ts";

const ALL = ["today", "agents", "tasks", "results", "routines", "apps", "computers", "settings"];

test("with no changes the sidebar keeps its usual order and the theme adds no CSS", () => {
  assert.deepEqual(arrangeNav(ALL, EMPTY_UI_CONFIG).map((e) => e.key), ALL);
  assert.equal(themeCss(EMPTY_UI_CONFIG), "");
  assert.equal(themeCss(null), "");
});

test("ordered entries come first, hidden ones go, settings always stays, custom pages follow", () => {
  const config = {
    ...EMPTY_UI_CONFIG,
    nav: { order: ["page:sales", "agents"], hidden: ["routines", "settings"], labels: {} },
    pages: [{ id: "sales", title: "Sales", in_nav: true }, { id: "off", title: "Off", in_nav: false }],
  };
  const out = arrangeNav(ALL, config);
  assert.deepEqual(out.slice(0, 2), [{ kind: "custom", id: "sales", title: "Sales" }, { kind: "page", key: "agents" }]);
  const keys = out.map((e) => e.key ?? e.id);
  assert.ok(!keys.includes("routines"));
  assert.ok(keys.includes("settings"));
  assert.ok(!keys.includes("off"));
});

test("a page the person may not see stays out even when ordered", () => {
  const config = { ...EMPTY_UI_CONFIG, nav: { order: ["today", "agents"], hidden: [], labels: {} } };
  assert.deepEqual(arrangeNav(["agents", "settings"], config).map((e) => e.key), ["agents", "settings"]);
});

test("only token names and hex colours reach the stylesheet", () => {
  const css = themeCss({
    ...EMPTY_UI_CONFIG,
    theme: { light: { accent: "#1d4ed8", ink: "red; } body { display:none", "x}y": "#fff" }, dark: { accent: "#123" } },
  });
  assert.match(css, /--accent: #1d4ed8;/);
  assert.match(css, /data-theme="dark"\] \{ --accent: #123; --accent-2: #123; \}/);
  assert.ok(!css.includes("display"));
  assert.ok(!css.includes("x}y"));
});

test("an accent without its own second stop makes the brand gradient flat in that accent", () => {
  const flat = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { accent: "#0f766e" }, dark: {} } });
  assert.match(flat, /--accent: #0f766e;/);
  assert.match(flat, /--accent-2: #0f766e;/);
  assert.ok(!flat.includes("--glass-"));
  assert.ok(!flat.includes("data-theme=\"dark\""));
});

test("an accent with its own second stop keeps it", () => {
  const both = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { accent: "#0f766e", "accent-2": "#115e59" }, dark: {} } });
  assert.match(both, /--accent: #0f766e;/);
  assert.match(both, /--accent-2: #115e59;/);
  assert.equal(both.match(/--accent-2:/g).length, 1);
  assert.ok(!both.includes("--glass-"));
});

test("a second stop alone, or an invalid accent, adds no stop of its own", () => {
  const stopOnly = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { "accent-2": "#115e59" }, dark: {} } });
  assert.match(stopOnly, /\{ --accent-2: #115e59; \}/);
  const invalid = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { accent: "red" }, dark: {} } });
  assert.equal(invalid, "");
});

test("an accent change keeps the glass; a surface or text change makes that theme's glass solid", () => {
  const accentOnly = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { accent: "#1d4ed8", focus: "#1d4ed8" }, dark: {} } });
  assert.ok(!accentOnly.includes("--glass-"));
  const surface = themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { "bg-app": "#fdf6e3" }, dark: { accent: "#123456" } } });
  const [light, dark] = surface.split("\n");
  assert.match(light, /--bg-app: #fdf6e3;/);
  assert.match(light, /--glass-bg-strong: var\(--bg-raised\);/);
  assert.match(light, /--glass-filter: none;/);
  assert.match(light, /--wash-a: transparent;/);
  assert.ok(!dark.includes("--glass-"));
});

// The custom properties in the first rule after `marker` whose selector contains `selector`.
function declared(css, marker, selector = ":root[data-theme]") {
  const at = css.indexOf(marker);
  assert.ok(at >= 0, `found ${marker}`);
  const open = css.indexOf("{", css.indexOf(selector, at));
  const close = css.indexOf("}", open);
  const found = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) found[m[1]] = m[2].trim();
  return found;
}

test("solid glass for agent colours matches the stylesheet's own fallbacks, for every glass fill", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const theme = declared(css, ':root,\n:root[data-theme="light"]', "{");
  const fills = Object.keys(theme).filter((name) => name.startsWith("glass-bg") || name === "glass-scrim").sort();
  assert.deepEqual(fills, ["glass-bg", "glass-bg-canvas", "glass-bg-chrome", "glass-bg-strong", "glass-scrim"]);
  const washes = Object.keys(theme).filter((name) => name.startsWith("wash-"));
  assert.deepEqual(washes, ["wash-a", "wash-b"]);
  const agent = declared(themeCss({ ...EMPTY_UI_CONFIG, theme: { light: { "bg-app": "#fdf6e3" }, dark: {} } }), "{", "{");
  for (const name of washes) assert.equal(agent[name], "transparent", `an agent theme clears --${name}`);
  const glass = Object.fromEntries(Object.entries(agent).filter(([name]) => name.startsWith("glass-")));
  for (const name of fills) assert.ok(name in glass, `an agent theme makes --${name} solid`);
  assert.equal(glass["glass-filter"], "none");
  // No backdrop filter, and reduced transparency or print: the same solid surfaces.
  assert.deepEqual(declared(css, "@supports not ((backdrop-filter"), glass);
  assert.deepEqual(declared(css, "@media (prefers-reduced-transparency: reduce), print"), glass);
  // Forced colours: every fill is the system canvas.
  const forced = declared(css, "@media (forced-colors: active) {\n  :root");
  for (const name of fills.filter((n) => n !== "glass-scrim")) assert.equal(forced[name], "Canvas");
});
