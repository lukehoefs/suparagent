import assert from "node:assert/strict";
import { test } from "node:test";
import { prefersReducedMotion, scrollBehavior } from "./reduced-motion.ts";

const media = (reduce) => (query) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" });

test("a script's smooth scroll becomes a jump when the person asked for less motion", () => {
  assert.equal(scrollBehavior(media(false)), "smooth");
  assert.equal(scrollBehavior(media(true)), "auto");
  assert.equal(prefersReducedMotion(media(true)), true);
});

test("without a way to ask (node, an old browser), motion is not assumed to be reduced", () => {
  assert.equal(prefersReducedMotion(null), false);
  assert.equal(prefersReducedMotion(() => { throw new Error("no media queries"); }), false);
  assert.equal(scrollBehavior(null), "smooth");
});
