import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { IDENTITY_COUNT, identityEndVar, identityGradient, identityIndex, identityVar, initialOf } from "./identity.ts";
import { ratio, tokens } from "../scripts/check-contrast.mjs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const shared = tokens(css, ":root {\n  --identity-1");

test("an agent always gets the same colour, inside the palette", () => {
  for (const id of [1, 2, 3, 99, 123456, "7"]) {
    const index = identityIndex(id);
    assert.equal(index, identityIndex(id));
    assert.ok(index >= 0 && index < IDENTITY_COUNT);
  }
  assert.equal(identityIndex(7), identityIndex("7"));
});

test("neighbouring ids do not all share a colour", () => {
  const colours = new Set(Array.from({ length: 30 }, (_, i) => identityIndex(i + 1)));
  assert.ok(colours.size >= 6);
});

test("the colour is a CSS variable that globals.css defines", () => {
  assert.match(identityVar(1), /^var\(--identity-([1-9]|10)\)$/);
  assert.match(identityEndVar(1), /^var\(--identity-end-([1-9]|10)\)$/);
  // The end stop belongs to the same slot as the start colour.
  for (const id of [1, 5, 42, "agent-12"]) {
    assert.equal(identityEndVar(id).replace("-end", ""), identityVar(id));
  }
});

test("the avatar face is a gradient from a slot's colour into its own end stop", () => {
  assert.equal(identityGradient(0), "linear-gradient(135deg, var(--identity-1), var(--identity-end-1))");
  assert.equal(identityGradient(9), "linear-gradient(135deg, var(--identity-10), var(--identity-end-10))");
  // The slot an agent's id hashes to.
  const index = identityIndex(42);
  assert.equal(identityGradient(index), `linear-gradient(135deg, ${identityVar(42)}, ${identityEndVar(42)})`);
});

test("an index outside the ten slots wraps instead of naming a token that does not exist", () => {
  assert.equal(identityGradient(10), identityGradient(0));
  assert.equal(identityGradient(-1), identityGradient(9));
  assert.equal(identityGradient(23), identityGradient(3));
  assert.equal(identityGradient(2.7), identityGradient(2));
  assert.equal(identityGradient(Number.NaN), identityGradient(0));
  assert.equal(identityGradient(Number.POSITIVE_INFINITY), identityGradient(0));
});

test("every gradient names two tokens globals.css defines, and white initials hold 4.5:1 on both", () => {
  for (let index = 0; index < IDENTITY_COUNT; index++) {
    const names = [...identityGradient(index).matchAll(/var\(--([\w-]+)\)/g)].map((match) => match[1]);
    assert.equal(names.length, 2);
    for (const name of names) {
      assert.match(shared[name] ?? "", /^#[0-9a-f]{6}$/i, `--${name} is a hex colour in globals.css`);
      assert.ok(ratio("#ffffff", shared[name]) >= 4.5, `white on --${name} is ${ratio("#ffffff", shared[name]).toFixed(2)}:1`);
    }
  }
});

test("the initial is the first letter or digit, upper-cased", () => {
  assert.equal(initialOf("scout"), "S");
  assert.equal(initialOf("  ✨ mira"), "M");
  assert.equal(initialOf("émile"), "É");
  assert.equal(initialOf("42 things"), "4");
  assert.equal(initialOf(""), "?");
  assert.equal(initialOf(null), "?");
  assert.equal(initialOf("---"), "?");
});

test("avatar initials: one letter for one word, two only for two words", async () => {
  const { initialsOf } = await import("./identity.ts");
  assert.equal(initialsOf("Atlas"), "A");
  assert.equal(initialsOf("atlas"), "A");
  assert.equal(initialsOf("LH Tech"), "LT");
  assert.equal(initialsOf("ada lovelace byron"), "AL");
  assert.equal(initialsOf("  ✨ mira"), "M");
  assert.equal(initialsOf("✨ Mira Bot"), "MB");
  assert.equal(initialsOf("X"), "X");
  assert.equal(initialsOf("42 things"), "4T");
  assert.equal(initialsOf("日本 語"), "日語");
  assert.equal(initialsOf(""), "?");
  assert.equal(initialsOf(null), "?");
  assert.equal(initialsOf("---"), "?");
});
