import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { BRAND_ICONS, brandSlug, isComposioLogo } from "./brand-icons.ts";
import { appOf } from "./tool-groups.ts";

// Brands simple-icons does not ship: they fall back to Composio's logo or a monogram.
const NOT_VENDORED = new Set(["slack", "salesforce"]);

test("every vendored mark is one 24 px path with a title and a colour, and its title finds it", () => {
  assert.ok(Object.keys(BRAND_ICONS).length >= 20);
  for (const [slug, icon] of Object.entries(BRAND_ICONS)) {
    assert.match(icon.path, /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/, slug);
    assert.match(icon.hex, /^#[0-9a-f]{6}$/, slug);
    assert.ok(icon.title.trim(), slug);
    assert.equal(brandSlug({ name: icon.title }), slug, icon.title);
    assert.equal(brandSlug({ app: slug }), slug, slug);
  }
});

test("every Composio starter app finds its mark by id and by name, except the brands simple-icons dropped", () => {
  const source = readFileSync(new URL("../../backend/app/composio_catalog.py", import.meta.url), "utf8");
  const curated = [...source.matchAll(/^ {4}"([a-z0-9_]+)": \{"name": "([^"]+)"/gm)].map((m) => [m[1], m[2]]);
  const starter = [...source.matchAll(/^ {4}\("([a-z0-9_]+)", "([^"]+)", "[^"]+", "[^"]+"\),$/gm)].map((m) => [m[1], m[2]]);
  assert.equal(curated.length + starter.length, 24, "the starter list changed: decide its icons here");
  for (const [app, name] of [...curated, ...starter]) {
    const expected = NOT_VENDORED.has(app) ? null : app === "twitter" ? "x" : app;
    assert.equal(brandSlug({ app }), expected, `${app} by id`);
    assert.equal(brandSlug({ name }), expected, `${name} by name`);
    assert.equal(brandSlug({ app, name }), expected, `${app} by both`);
  }
});

test("the community listings get no wrong mark (none of them is in simple-icons)", () => {
  const dir = new URL("../../marketplace/plugins/community/", import.meta.url);
  const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 3);
  for (const file of files) {
    const listing = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    // "Pixeltable Docs" at docs.pixeltable.com must not read as Google Docs, nor You.com as X.
    assert.equal(brandSlug({ name: listing.name, url: listing.url }), null, listing.name);
  }
});

test("the apps tool groups recognise map to their marks", () => {
  const groups = {
    Gmail: "gmail", Outlook: null, "Google Sheets": "googlesheets", "Google Drive": "googledrive",
    "Google Calendar": "googlecalendar", "Google Docs": "googledocs", Slack: null, HubSpot: "hubspot",
    GitHub: "github", Notion: "notion", Airtable: "airtable", "Web search": "searxng", Computer: null, Other: null,
  };
  for (const [label, expected] of Object.entries(groups)) assert.equal(brandSlug({ name: label }), expected, label);
  // Through appOf, from the tool names a server reports.
  assert.equal(brandSlug({ name: appOf("searxng_web_search") }), "searxng");
  assert.equal(brandSlug({ name: appOf("web_url_read") }), "searxng");
  assert.equal(brandSlug({ name: appOf("GOOGLESHEETS_BATCH_GET") }), "googlesheets");
  assert.equal(brandSlug({ name: appOf("computer_screenshot") }), null);
});

test("a tool name alone finds its app", () => {
  assert.equal(brandSlug({ name: "GITHUB_CREATE_AN_ISSUE" }), "github");
  assert.equal(brandSlug({ name: "gmail_search_messages" }), "gmail");
  assert.equal(brandSlug({ name: "googlecalendar_find_event" }), "googlecalendar");
  assert.equal(brandSlug({ name: "searxng_web_search" }), "searxng");
});

test("a server is matched by its name, then by its address", () => {
  assert.equal(brandSlug({ name: "Gmail (work)" }), "gmail");
  assert.equal(brandSlug({ name: "My Google Sheets MCP" }), "googlesheets");
  assert.equal(brandSlug({ name: "Twitter bot" }), "x");
  assert.equal(brandSlug({ name: "X (Twitter)" }), "x");
  assert.equal(brandSlug({ name: "X" }), "x");
  assert.equal(brandSlug({ name: "Docs", url: "https://mcp.notion.com/mcp" }), "notion");
  assert.equal(brandSlug({ name: "Team tracker", url: "https://mcp.linear.app/sse" }), "linear");
  assert.equal(brandSlug({ name: "Copilot", url: "https://api.githubcopilot.com/mcp/" }), "github");
  assert.equal(brandSlug({ name: "Files", url: "www.dropbox.com" }), "dropbox");
  assert.equal(brandSlug({ name: "Gateway", url: "https://gmail-tools.example.workers.dev/mcp" }), "gmail");
  // The id wins over the name, the whole name over a word in it.
  assert.equal(brandSlug({ app: "twitter", name: "Something else" }), "x");
  assert.equal(brandSlug({ app: "notion", name: "Gmail" }), "notion");
});

test("short or generic words never match a mark", () => {
  for (const name of ["Xero", "Box", "Linux tools", "Docs", "Drive", "Sheets", "Calendar", "Brave web search", "Atlas", "", "  "]) {
    assert.equal(brandSlug({ name }), null, JSON.stringify(name));
  }
  assert.equal(brandSlug({ name: "Tools", url: "https://x.example.com" }), null);
  assert.equal(brandSlug({ name: "Tools", url: "not an address" }), null);
  assert.equal(brandSlug({}), null);
  assert.equal(brandSlug({ app: null, name: null, url: null }), null);
});

test("a logo is loaded only from https on a Composio host", () => {
  assert.equal(isComposioLogo("https://logos.composio.dev/api/github"), true);
  assert.equal(isComposioLogo("https://composio.dev/logo.png"), true);
  assert.equal(isComposioLogo("https://logos.composio.dev:443/api/slack"), true);
  for (const url of [
    "http://logos.composio.dev/api/github",
    "https://composio.dev.example.com/x.png",
    "https://example.com/composio.dev/x.png",
    "https://evilcomposio.dev/x.png",
    "https://user:secret@logos.composio.dev/x.png",
    "https://logos.composio.dev:8443/x.png",
    `https://logos.composio.dev/${"a".repeat(500)}`,
    "data:image/png;base64,AAAA",
    "not a url",
    "",
    null,
    undefined,
  ]) {
    assert.equal(isComposioLogo(url), false, String(url).slice(0, 60));
  }
});
