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

test("cn knows the type steps and the reading measure", () => {
  // A size step is a font size, not a colour, so a text colour stays beside it.
  for (const step of ["text-2xs", "text-lead", "text-d1", "text-d2", "text-chat", "text-h1"]) {
    assert.equal(cn(step, "text-muted"), `${step} text-muted`);
  }
  assert.equal(cn("text-body", "text-chat"), "text-chat");
  assert.equal(cn("text-d2", "text-d1"), "text-d1");
  assert.equal(cn("max-w-full", "max-w-measure"), "max-w-measure");
});

test("cn knows the radius and the dialog shadow steps", () => {
  assert.equal(cn("rounded-card", "rounded-panel"), "rounded-panel");
  assert.equal(cn("rounded-xs", "rounded-field"), "rounded-field");
  assert.equal(cn("shadow-pop", "shadow-modal"), "shadow-modal");
});
