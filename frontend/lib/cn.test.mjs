import assert from "node:assert/strict";
import { test } from "node:test";
import { cn } from "./cn.ts";

test("cn drops falsy values and lets the last utility win", () => {
  assert.equal(cn("p-2", false && "x", undefined, "p-4"), "p-4");
  assert.equal(cn("text-ink", ["font-medium", { hidden: true }]), "text-ink font-medium hidden");
});

test("cn knows the theme's elevation steps and the brand gradient", () => {
  // A step is a shadow, not a shadow colour: a later step replaces it, a colour sits beside it.
  assert.equal(cn("shadow-1", "shadow-3"), "shadow-3");
  assert.equal(cn("shadow-card", "shadow-accent"), "shadow-accent");
  assert.equal(cn("shadow-2", "shadow-black/10"), "shadow-2 shadow-black/10");
  // The gradient is a background image, so a fill colour (a fallback or a hover) stays with it.
  assert.equal(cn("bg-accent-gradient", "bg-accent"), "bg-accent-gradient bg-accent");
  assert.equal(cn("bg-accent", "bg-raised"), "bg-raised");
  assert.equal(cn("bg-accent-gradient", "bg-none"), "bg-none");
});
