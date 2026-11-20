import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NEUTRAL_ACCENT, agentAccent } from "./agent-accent.ts";
import { identityIndex, identityVar } from "./identity.ts";
import { agentTintRatios, tokens } from "../scripts/check-contrast.mjs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const KEYS = ["--agent-accent", "--agent-accent-soft", "--agent-accent-line"];

test("an agent's tint comes from its identity colour, the same slot as its avatar", () => {
  for (const id of [1, 2, 7, 42, 123456, "9"]) {
    const vars = agentAccent(id);
    assert.deepEqual(Object.keys(vars), KEYS);
    assert.ok(vars["--agent-accent"].includes(identityVar(id)), `${id}: ${vars["--agent-accent"]}`);
    assert.deepEqual(agentAccent(id), vars, "stable for the same id");
  }
  assert.deepEqual(agentAccent(7), agentAccent("7"));
  // Two agents in different slots get different marks.
  const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((id) => identityIndex(id) !== identityIndex(1));
  assert.notEqual(agentAccent(1)["--agent-accent"], agentAccent(a)["--agent-accent"]);
});

test("the soft fill and the line follow the mark set beside them", () => {
  const vars = agentAccent(3);
  assert.match(vars["--agent-accent-soft"], /^color-mix\(in srgb, var\(--agent-accent\) var\(--agent-soft-mix, \d+%\), transparent\)$/);
  assert.match(vars["--agent-accent-line"], /^color-mix\(in srgb, var\(--agent-accent\) var\(--agent-line-mix, \d+%\), transparent\)$/);
  assert.match(vars["--agent-accent"], /^color-mix\(in srgb, var\(--identity-([1-9]|10)\), #fff var\(--agent-lift, 0%\)\)$/);
});

test("no agent gives the neutral set, the same as globals.css outside any agent", () => {
  for (const none of [null, undefined, ""]) assert.deepEqual(agentAccent(none), { ...NEUTRAL_ACCENT });
  // A copy each time, so a caller cannot change the shared neutral values.
  const copy = agentAccent(null);
  copy["--agent-accent"] = "red";
  assert.equal(NEUTRAL_ACCENT["--agent-accent"], "var(--ink-faint)");
  const root = tokens(css, ":root {\n  --agent-lift");
  for (const key of KEYS) assert.equal(root[key.slice(2)], NEUTRAL_ACCENT[key], key);
});

test("every variable the tint names is defined in globals.css, per theme where it varies", () => {
  const shared = tokens(css, ":root {\n  --identity-1");
  const light = tokens(css, ":root {\n  --agent-lift");
  const dark = tokens(css, ':root[data-theme="dark"] {\n  --agent-lift');
  for (const knob of ["agent-lift", "agent-soft-mix", "agent-line-mix"]) {
    assert.match(light[knob] ?? "", /^\d+%$/, `light ${knob}`);
    assert.match(dark[knob] ?? "", /^\d+%$/, `dark ${knob}`);
  }
  // The light theme uses the identity colours as they are; the dark one lifts them.
  assert.equal(light["agent-lift"], "0%");
  assert.ok(parseFloat(dark["agent-lift"]) > 0);
  for (let i = 0; i < 10; i++) {
    const id = [...Array(500).keys()].find((n) => identityIndex(n) === i);
    const name = /var\(--(identity-\d+)\)/.exec(agentAccent(id)["--agent-accent"])[1];
    assert.match(shared[name] ?? "", /^#[0-9a-f]{6}$/i, name);
  }
  // Tailwind utilities for the three.
  for (const [utility, key] of [["agent", "agent-accent"], ["agent-soft", "agent-accent-soft"], ["agent-line", "agent-accent-line"]]) {
    assert.match(css, new RegExp(`--color-${utility}:\\s*var\\(--${key}\\);`));
  }
});

test("the mark holds 3:1 and text holds 4.5:1 on the soft fill, for all ten identities in both themes", () => {
  const rows = agentTintRatios(css);
  // Ten identities, two themes: five grounds for the mark, eight text colours on four grounds.
  assert.equal(rows.length, 2 * 10 * (5 + 8 * 4));
  const failing = rows.filter(([, , , got, min]) => got < min);
  assert.deepEqual(failing.map(([theme, fg, ground, got, min]) => `${theme} ${fg} on ${ground}: ${got.toFixed(2)} < ${min}`), []);
});
