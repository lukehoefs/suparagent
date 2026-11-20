import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ARC_SHARE, IDLE_STROKE, RING_SIZES, ringGeometry, shownStatus } from "./avatar-ring.ts";

const SIZES = Object.keys(RING_SIZES);

test("every avatar size has a ring, from the 16 px face to the 48 px one", () => {
  assert.deepEqual(SIZES, ["xxs", "xs", "sm", "md", "row", "lg", "xl"]);
  // The face pixels match the Tailwind sizes Avatar.tsx gives the same names.
  const avatar = readFileSync(new URL("../components/ui/Avatar.tsx", import.meta.url), "utf8");
  const px = { "size-4": 16, "size-5": 20, "size-6": 24, "size-8": 32, "size-[34px]": 34, "size-11": 44, "size-12": 48 };
  const table = /const SIZES = \{([^}]+)\}/.exec(avatar)[1];
  for (const [, size, cls] of table.matchAll(/(\w+): "([^"]+)"/g)) assert.equal(RING_SIZES[size].face, px[cls], size);
});

test("from 32 px up the ring is 2 px wide and sits 2 px off the face, as designed", () => {
  for (const size of ["md", "row", "lg", "xl"]) {
    const ring = ringGeometry(size);
    assert.equal(ring.stroke, 2);
    assert.equal(ring.out, 4);
    assert.equal(ring.box, RING_SIZES[size].face + 8);
  }
  // Smaller faces get a slimmer ring, never a heavier one.
  for (const size of ["xxs", "xs", "sm"]) assert.ok(ringGeometry(size).out < 4, size);
});

test("the ring's centre line runs between the face and the box edge", () => {
  for (const size of SIZES) {
    const { box, mid, r, stroke, out } = ringGeometry(size);
    assert.equal(mid, box / 2);
    assert.equal(r + stroke / 2, mid, `${size}: the stroke's outer edge is the box edge`);
    assert.ok(r - stroke / 2 > RING_SIZES[size].face / 2, `${size}: a gap between face and ring`);
    assert.equal(out, RING_SIZES[size].gap + stroke);
  }
});

test("the working arc is 36% of the circle, never the whole ring", () => {
  for (const size of SIZES) {
    const { dash, r } = ringGeometry(size);
    const [on, off] = dash.split(" ").map(Number);
    const length = 2 * Math.PI * r;
    assert.ok(Math.abs(on - ARC_SHARE * length) < 0.01, size);
    assert.ok(off >= length - on, `${size}: the gap closes the circle`);
    assert.ok(on / length < 0.5);
  }
});

test("the idle ring is thinner and keeps the same outer edge", () => {
  for (const size of SIZES) {
    const { idleOut, idleStroke, out, stroke } = ringGeometry(size);
    assert.equal(idleStroke, IDLE_STROKE);
    assert.ok(idleStroke <= stroke);
    assert.equal(idleOut - idleStroke, out - stroke, `${size}: the same gap off the face`);
  }
});

test("the error badge's centre sits on the ring at the bottom right", () => {
  for (const size of SIZES) {
    const { badge, badgeOffset, r } = ringGeometry(size);
    const face = RING_SIZES[size].face;
    // From the face's centre, right and down to the badge's centre.
    const reach = face / 2 - badgeOffset - badge / 2;
    assert.ok(Math.abs(reach - Math.SQRT1_2 * r) < 0.01, `${size}: ${reach} vs ${Math.SQRT1_2 * r}`);
    assert.ok(badge <= 15 && badge >= 8);
  }
  assert.equal(ringGeometry("xl").badge, 15);
});

test("the waiting halo breathes from a rest to a larger peak, at most 5 px", () => {
  for (const size of SIZES) {
    const { haloRest, haloPeak } = ringGeometry(size);
    assert.ok(haloRest > 0 && haloRest < haloPeak && haloPeak <= 5, size);
  }
  assert.deepEqual([ringGeometry("md").haloRest, ringGeometry("md").haloPeak], [2, 5]);
});

test("status wins over the older activity alias, which still works on its own", () => {
  assert.equal(shownStatus(undefined, "working"), "working");
  assert.equal(shownStatus(undefined, "waiting"), "waiting");
  assert.equal(shownStatus(undefined, null), null);
  assert.equal(shownStatus(undefined, undefined), null);
  assert.equal(shownStatus("error", "working"), "error");
  assert.equal(shownStatus("idle", undefined), "idle");
  assert.equal(shownStatus(null, "working"), null);
});

test("the ring keyframes are in globals.css, and both loops run only with motion allowed", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /--animate-ring-spin:\s*ring-spin 1\.2s linear infinite;/);
  assert.match(css, /--animate-ring-halo:\s*ring-halo 1\.6s ease-in-out infinite;/);
  assert.match(css, /@keyframes ring-spin/);
  assert.match(css, /@keyframes ring-halo/);
  const avatar = readFileSync(new URL("../components/ui/Avatar.tsx", import.meta.url), "utf8");
  for (const name of ["animate-ring-spin", "animate-ring-halo"]) {
    const uses = avatar.match(new RegExp(`\\S*${name}`, "g")) ?? [];
    assert.ok(uses.length > 0, name);
    for (const use of uses) assert.equal(use, `motion-safe:${name}`);
  }
  // The old bare pulse on the working dot is gone.
  assert.doesNotMatch(avatar, /animate-pulse/);
});
