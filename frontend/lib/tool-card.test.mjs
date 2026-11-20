import assert from "node:assert/strict";
import { test } from "node:test";
import { runningMs, toolGlyph, toolHeading, toolsTotalMs } from "./tool-card.ts";

test("an app tool is headed by its app and its own name, with the app's logo when one is vendored", () => {
  assert.deepEqual(toolHeading("mcp__composio__GMAIL_FETCH_EMAILS"), { app: "Gmail", tool: "GMAIL_FETCH_EMAILS", slug: "gmail", glyph: "mail" });
  const github = toolHeading("mcp__composio__GITHUB_LIST_ISSUES");
  assert.equal(github.app, "GitHub");
  assert.equal(github.slug, "github");
  // An unknown app is named after its server; the tool keeps its own name.
  assert.deepEqual(toolHeading("mcp__acme_crm__find_contact"), { app: "Acme Crm", tool: "find_contact", slug: null, glyph: "search" });
});

test("a custom server's call takes the server and the tool from its card summary", () => {
  const h = toolHeading("mcp__community__community_ab12cd", "Custom MCP SearXNG (search.example): searxng_web_search");
  assert.equal(h.app, "SearXNG");
  assert.equal(h.tool, "searxng_web_search");
  assert.equal(h.slug, "searxng");
  // A summary that does not name a tool leaves the alias as it is.
  assert.equal(toolHeading("mcp__community__community_ab12cd", "Marketplace tool call").tool, "mcp__community__community_ab12cd");
});

test("an engine's own tool has no app and never borrows a brand: WebSearch is not SearXNG", () => {
  assert.deepEqual(toolHeading("WebSearch"), { app: null, tool: "WebSearch", slug: null, glyph: "search" });
  assert.equal(toolHeading("Bash").glyph, "terminal");
  assert.equal(toolHeading("WebFetch").glyph, "web");
  assert.equal(toolHeading("Read").glyph, "read");
  assert.equal(toolHeading("Edit").glyph, "write");
});

test("the kind of work is read from whole words of the name, in any case style", () => {
  assert.equal(toolGlyph("computer_screenshot"), "computer");
  assert.equal(toolGlyph("read_rate_sheet"), "read");
  assert.equal(toolGlyph("web_url_read"), "web");
  assert.equal(toolGlyph("truncate_table"), "data", "'run' inside 'truncate' is not a command");
  assert.equal(toolGlyph("TodoWrite"), "write");
  assert.equal(toolGlyph("frobnicate"), "tool");
});

test("a running call's elapsed time runs from its start, else from when it was first seen", () => {
  assert.equal(runningMs("2026-11-20T10:00:00Z", 0, Date.parse("2026-11-20T10:00:04Z")), 4000);
  assert.equal(runningMs(undefined, 1000, 3500), 2500);
  assert.equal(runningMs("not a date", 1000, 1500), 500);
  assert.equal(runningMs("2026-11-20T10:00:05Z", 0, Date.parse("2026-11-20T10:00:04Z")), 0, "never negative");
});

test("a run's total is the sum of each call's own time, and unknown while any call runs", () => {
  const call = (key, start, end, state = "done") => ({ key, state, startedAt: start, endedAt: end });
  const tools = [call("a", "2026-11-20T10:00:00Z", "2026-11-20T10:00:01.5Z"), call("b", "2026-11-20T10:00:02Z", "2026-11-20T10:00:12Z")];
  assert.equal(toolsTotalMs(tools), 11500);
  // A call that waited for an answer counts from the answer.
  assert.equal(toolsTotalMs(tools, { b: { resolvedAt: "2026-11-20T10:00:10Z" } }), 3500);
  assert.equal(toolsTotalMs([...tools, call("c", "2026-11-20T10:00:13Z", undefined, "running")]), null);
  assert.equal(toolsTotalMs([call("d", undefined, undefined, "stopped")]), null);
  assert.equal(toolsTotalMs([]), null);
});
