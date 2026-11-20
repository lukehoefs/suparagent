import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { en } from "./i18n.ts";

// The redesign's empty-state parts (components/ui/Starters.tsx, illustrations.tsx, EmptyState.tsx)
// are TSX, which node cannot load, so these checks read their source.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (file) => readFileSync(path.join(root, file), "utf8");

test("starters and illustrations carry no hard-coded copy", () => {
  const offenders = [];
  for (const file of ["components/ui/Starters.tsx", "components/ui/illustrations.tsx"]) {
    source(file).split("\n").forEach((line, i) => {
      if (/>\s*[A-Za-z][^<>{}]*</.test(line)) offenders.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
  assert.ok("starters.label" in en, "the starters' group name is translated");
});

test("illustrations follow the palette and stay out of the accessibility tree", () => {
  const file = source("components/ui/illustrations.tsx");
  assert.deepEqual(file.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi) ?? [], [], "no fixed colours: currentColor and the tokens only");
  assert.match(file, /aria-hidden="true"/);
  assert.match(file, /focusable="false"/);
  const names = file.match(/ILLUSTRATION_NAMES[^=]*=\s*\[([^\]]*)\]/)[1].match(/"(\w+)"/g).map((name) => name.slice(1, -1));
  assert.deepEqual(names, ["today", "tasks", "results", "routines", "activity"]);
  for (const name of names) assert.match(file, new RegExp(`^\\s+${name}: \\(`, "m"), `${name} has a drawing`);
});

test("starter buttons are touch-sized and the row shows at most three", () => {
  const file = source("components/ui/Starters.tsx");
  assert.match(file, /touch:min-h-touch/);
  assert.match(file, /export const MAX_STARTERS = 3;/);
  assert.match(file, /items\.slice\(0, MAX_STARTERS\)/);
  assert.match(file, /role="group"/);
});

test("EmptyState keeps its old output when the new props are not given", () => {
  const file = source("components/ui/EmptyState.tsx");
  // The icon still renders as before when there is no illustration, and starters only when given.
  assert.match(file, /\) : icon \? \(/);
  assert.match(file, /suggestions\?\.length \? <Starters/);
});
