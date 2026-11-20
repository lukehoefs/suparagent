import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import { en, LOCALES, translate } from "./i18n.ts";
import { redesignSharedMessages } from "./locales/redesign-shared-extra.ts";
import { redesignP1Messages } from "./locales/redesign-p1-extra.ts";
import { redesignP2Messages } from "./locales/redesign-p2-extra.ts";
import { redesignP3Messages } from "./locales/redesign-p3-extra.ts";
import { redesignP4Messages } from "./locales/redesign-p4-extra.ts";
import { redesignP5Messages } from "./locales/redesign-p5-extra.ts";
import { redesignP6Messages } from "./locales/redesign-p6-extra.ts";
import { redesignP7Messages } from "./locales/redesign-p7-extra.ts";

// The redesign's copy lives in one table per track (lib/locales/redesign-*-extra.ts) so parallel
// work never edits the same file. tsc already requires every key in all 13 locales; these checks
// catch what it cannot: a table that is not registered, a value left blank, in English or as a
// [placeholder], a {placeholder} lost in translation, and a key that another table also defines
// (lib/i18n.ts merges the tables in order, so the later one would silently win).
const here = path.dirname(fileURLToPath(import.meta.url));
const TABLES = {
  "redesign-shared-extra.ts": redesignSharedMessages,
  "redesign-p1-extra.ts": redesignP1Messages,
  "redesign-p2-extra.ts": redesignP2Messages,
  "redesign-p3-extra.ts": redesignP3Messages,
  "redesign-p4-extra.ts": redesignP4Messages,
  "redesign-p5-extra.ts": redesignP5Messages,
  "redesign-p6-extra.ts": redesignP6Messages,
  "redesign-p7-extra.ts": redesignP7Messages,
};

// A translation may equal the English only for a name or code every language keeps as it is (a
// product name, "OK" in some languages). Add the exact "<locale> <key>" with a comment saying why.
const SAME_AS_ENGLISH = new Set([]);

const placeholders = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

test("every redesign table is checked here, registered, and has all 13 locales", () => {
  const files = readdirSync(path.join(here, "locales")).filter((name) => /^redesign-.+-extra\.ts$/.test(name)).sort();
  assert.deepEqual(files, Object.keys(TABLES).sort(), "add a new redesign table to TABLES above and to lib/i18n.ts");
  for (const [file, table] of Object.entries(TABLES)) {
    assert.deepEqual(Object.keys(table).sort(), [...LOCALES].sort(), `${file} exports every locale`);
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(table[locale])) {
        assert.equal(translate(locale, key), value, `${file} ${locale} ${key} is what the app shows`);
      }
    }
    for (const key of Object.keys(table.en)) assert.ok(key in en, `${file} ${key} is in the English table`);
  }
});

test("redesign copy is filled in, translated, and keeps its placeholders", () => {
  const wrong = [];
  for (const [file, table] of Object.entries(TABLES)) {
    for (const [key, english] of Object.entries(table.en)) {
      for (const locale of LOCALES) {
        const value = table[locale][key];
        if (typeof value !== "string" || !value.trim()) wrong.push(`${file} ${locale} ${key}: empty`);
        else if (/\[[^\]]*\]/.test(value)) wrong.push(`${file} ${locale} ${key}: bracketed placeholder`);
        else if (placeholders(value).join() !== placeholders(english).join()) wrong.push(`${file} ${locale} ${key}: placeholders differ`);
        else if (locale !== "en" && value === english && !SAME_AS_ENGLISH.has(`${locale} ${key}`)) wrong.push(`${file} ${locale} ${key}: still English`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

// Keys of the base English table in lib/i18n.ts, read from its source: the exported `en` already
// has every catalog merged in, so it cannot say where a key came from.
function baseKeys() {
  const source = readFileSync(path.join(here, "i18n.ts"), "utf8");
  const start = source.indexOf("export const en = {");
  const end = source.indexOf("} as const;", start);
  assert.ok(start >= 0 && end > start, "the base English table is where this test expects it");
  return [...source.slice(start, end).matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]);
}

test("no redesign key is defined anywhere else", async () => {
  const owner = new Map(baseKeys().map((key) => [key, "lib/i18n.ts"]));
  for (const name of readdirSync(path.join(here, "locales")).filter((n) => n.endsWith("-extra.ts") && !n.startsWith("redesign-"))) {
    const exported = await import(pathToFileURL(path.join(here, "locales", name)).href);
    for (const table of Object.values(exported)) {
      for (const key of Object.keys(table?.en ?? {})) if (!owner.has(key)) owner.set(key, name);
    }
  }
  const clashes = [];
  for (const [file, table] of Object.entries(TABLES)) {
    for (const key of Object.keys(table.en)) {
      if (owner.has(key)) clashes.push(`${key}: ${file} and ${owner.get(key)}`);
      owner.set(key, file);
    }
  }
  assert.deepEqual(clashes, []);
});
