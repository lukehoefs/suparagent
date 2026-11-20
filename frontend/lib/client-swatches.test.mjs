import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { CLIENT_SWATCHES, swatchFor } from "./client-swatches.ts";

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "app", "globals.css"), "utf8");

test("the client swatches are the ten identity colours of app/globals.css, in slot order", () => {
  const identity = Array.from({ length: 10 }, (_, i) => {
    const match = new RegExp(`--identity-${i + 1}:\\s*(#[0-9a-fA-F]{6});`).exec(css);
    assert.ok(match, `--identity-${i + 1} is missing from globals.css`);
    return match[1].toLowerCase();
  });
  assert.deepEqual([...CLIENT_SWATCHES], identity);
});

test("every swatch is a #rrggbb value the backend keeps", () => {
  // backend/app/routers/clients.py replaces anything else with its default.
  for (const swatch of CLIENT_SWATCHES) assert.match(swatch, /^#[0-9a-f]{6}$/);
});

test("a new client's colour is one of the swatches, stable for its id", () => {
  for (const id of ["a1b2c3d4e5f6", "000000000000", "ffffffffffff", "x"]) {
    assert.ok(CLIENT_SWATCHES.includes(swatchFor(id)));
    assert.equal(swatchFor(id), swatchFor(id));
  }
  const seen = new Set(Array.from({ length: 40 }, (_, i) => swatchFor(`client-${i}`)));
  assert.ok(seen.size > 3, "new clients should not all get the same colour");
});
