import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The motion rules (RULES: every animation 200 ms or less, except the looping status ring and
// halo; CSS only; reduced motion respected), checked against globals.css itself.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const LOOPS = new Set(["ring-spin", "ring-halo"]);

// --dur-fast and friends, as milliseconds.
const durations = Object.fromEntries([...css.matchAll(/--(dur-[\w-]+):\s*(\d+)ms;/g)].map(([, name, ms]) => [name, Number(ms)]));
const ms = (token) => {
  const plain = /^(\d*\.?\d+)(ms|s)$/.exec(token);
  if (plain) return Number(plain[1]) * (plain[2] === "s" ? 1000 : 1);
  const named = /^var\(--(dur-[\w-]+)\)$/.exec(token);
  if (named && named[1] in durations) return durations[named[1]];
  return null;
};
// Every --animate-* entry: its keyframe and the first time in it (the duration).
const animations = [...css.matchAll(/--animate-([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => {
  const parts = value.trim().split(/\s+/);
  const duration = parts.map(ms).find((value) => value !== null);
  return { name, keyframes: parts[0], duration, infinite: parts.includes("infinite") };
});

test("every animation the theme names takes 200 ms or less, except the two status loops", () => {
  assert.ok(animations.length >= 10, `found ${animations.length}`);
  for (const { name, duration, infinite } of animations) {
    assert.equal(typeof duration, "number", `${name} has a readable duration`);
    if (LOOPS.has(name)) assert.ok(infinite, `${name} loops`);
    else {
      assert.ok(duration <= 200, `${name} is ${duration} ms`);
      assert.ok(!infinite, `${name} does not loop`);
    }
  }
});

test("every animation's keyframes exist", () => {
  for (const { name, keyframes } of animations) assert.match(css, new RegExp(`@keyframes ${keyframes}\\s*\\{`), name);
});

test("the motion primitives are there, at the designed lengths", () => {
  const byName = Object.fromEntries(animations.map((animation) => [animation.name, animation]));
  assert.equal(byName["page-in"]?.duration, 160);
  assert.equal(byName["list-in"]?.duration, 160);
  assert.equal(byName["panel-in"]?.duration, 180);
  // They hold the first frame while waiting and leave no transform behind (a lingering transform
  // would trap position: fixed children).
  for (const name of ["page-in", "list-in", "panel-in"]) {
    assert.match(css, new RegExp(`--animate-${name}:[^;]*\\bbackwards;`), name);
    assert.doesNotMatch(css, new RegExp(`--animate-${name}:[^;]*\\b(forwards|both)\\b`), name);
  }
  // Enter offsets: 4 px up for pages and list items, 8 px across for panels.
  assert.match(css, /@keyframes page-in\s*\{\s*from \{ opacity: 0; transform: translateY\(4px\); \}/);
  assert.match(css, /@keyframes list-in\s*\{\s*from \{ opacity: 0; transform: translateY\(4px\); \}/);
  assert.match(css, /@keyframes panel-in\s*\{\s*from \{ opacity: 0; transform: translateX\(var\(--panel-from, 8px\)\); \}/);
});

test("a staggered list waits at most 150 ms, and not at all under reduced motion", () => {
  const value = /--animate-list-in:([^;]+);/.exec(css)[1];
  const cap = Number(/min\(var\(--list-index, 0\), (\d+)\)/.exec(value)[1]);
  const step = ms(/--list-stagger:\s*([^;]+);/.exec(css)[1].trim());
  assert.ok(cap * step <= 150, `${cap} x ${step} ms`);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*:root \{\s*--list-stagger: 0ms;/);
});

test("press feedback scales to 0.98 over 90 ms, only with motion allowed and never when disabled", () => {
  const press = /@utility press \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
  assert.match(press, /scale 90ms var\(--ease-ui\)/);
  assert.match(press, /@media \(prefers-reduced-motion: no-preference\) \{\s*&:active:not\(:disabled, \[aria-disabled="true"\]\) \{\s*scale: 0\.98;/);
});

test("reduced motion stops animations, transitions and page view transitions", () => {
  const block = /@media \(prefers-reduced-motion: reduce\) \{\n  \*, \*::before, \*::after \{([\s\S]*?)\n\}\n/.exec(css)?.[0] ?? "";
  assert.match(block, /animation-duration: 0\.01ms !important;/);
  assert.match(block, /transition-duration: 0\.01ms !important;/);
  // The view transition pseudo-elements get a rule of their own, so a browser without them keeps
  // the rule for everything else.
  assert.match(block, /\n  ::view-transition-group\(\*\),\n  ::view-transition-image-pair\(\*\),\n  ::view-transition-old\(\*\),\n  ::view-transition-new\(\*\) \{\n    animation-duration: 0\.01ms !important;/);
  assert.doesNotMatch(block, /\*::after,\s*::view-transition/);
});
