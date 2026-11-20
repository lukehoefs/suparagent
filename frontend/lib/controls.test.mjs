import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { cn } from "./cn.ts";
import { BUTTON_BASE, CONTROL, SIZES, VARIANTS } from "../components/ui/control-styles.ts";

// The buttons and fields of the Phase 1 design (components/ui/control-styles.ts): the brand gradient
// on primary with its hover and press, a grey disabled look instead of a fade, 44 px on touch, and
// fields with a 3:1 edge, a focus halo and an error halo.

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (file) => readFileSync(path.join(root, file), "utf8");
const words = (s) => s.split(/\s+/).filter(Boolean);

test("cn keeps every class of every button variant and size", () => {
  for (const [variant, classes] of Object.entries(VARIANTS)) {
    for (const [size, sizeClasses] of Object.entries(SIZES)) {
      const merged = new Set(words(cn(BUTTON_BASE, classes, sizeClasses)));
      // lg swaps the field corner for its own 12 px one; nothing else may be dropped.
      const expected = [...words(BUTTON_BASE), ...words(classes), ...words(sizeClasses)].filter((c) => !(size === "lg" && c === "rounded-field"));
      for (const c of expected) assert.ok(merged.has(c), `${variant}/${size} lost ${c}`);
    }
  }
});

test("primary is the brand gradient with a hover, a press and the glow read from the element", () => {
  const primary = words(VARIANTS.primary);
  for (const c of ["bg-accent", "bg-accent-gradient", "text-accent-fg", "shadow-accent", "not-disabled:hover:brightness-106", "not-disabled:active:brightness-94", "not-disabled:active:shadow-(--accent-press)"]) {
    assert.ok(primary.includes(c), `primary lacks ${c}`);
  }
  // Every variant sinks a little when pressed (motion-safe), and nothing else uses the gradient.
  assert.match(BUTTON_BASE, /not-disabled:active:motion-safe:scale-\[0\.985\]/);
  for (const [variant, classes] of Object.entries(VARIANTS)) {
    if (variant !== "primary") assert.doesNotMatch(classes, /accent-gradient|shadow-accent/, `${variant} uses the brand gradient`);
  }
});

test("the press and hover finish within 120 ms", () => {
  assert.match(BUTTON_BASE, /\bduration-\(--dur-fast\)/);
  const fast = /--dur-fast:\s*(\d+)ms/.exec(source("app/globals.css"));
  assert.ok(fast && Number(fast[1]) <= 120, `--dur-fast is ${fast?.[1]}ms`);
});

test("a disabled button is a grey fill with a faint label, not a fade, and a busy one keeps its look", () => {
  assert.doesNotMatch(BUTTON_BASE, /opacity/);
  for (const c of ["disabled:not-aria-busy:bg-hover", "disabled:not-aria-busy:bg-none", "disabled:not-aria-busy:text-faint", "disabled:not-aria-busy:shadow-none", "disabled:cursor-not-allowed"]) {
    assert.ok(words(BUTTON_BASE).includes(c), `BUTTON_BASE lacks ${c}`);
  }
});

test("every button size is 44 px on a touch screen", () => {
  for (const [size, classes] of Object.entries(SIZES)) {
    assert.ok(/(^|\s)(touch:)?h-touch(\s|$)/.test(classes), `${size} is not 44 px on touch`);
  }
  assert.match(SIZES.sm, /\bh-control-md\b/);
  assert.match(SIZES.md, /\bh-control\b/);
});

test("text fields have a 3:1 edge, a focus halo and an error halo, and no fade when disabled", () => {
  const control = words(CONTROL);
  for (const c of ["border-line-field", "focus-visible:border-focus", "focus-visible:shadow-[0_0_0_1px_var(--focus)]", "focus-visible:ring-3", "focus-visible:ring-(--focus-halo)", "aria-[invalid=true]:border-danger", "aria-[invalid=true]:ring-(--danger-halo)", "disabled:bg-inset", "disabled:text-faint", "touch:text-base"]) {
    assert.ok(control.includes(c), `CONTROL lacks ${c}`);
  }
  assert.doesNotMatch(CONTROL, /opacity/);
  const merged = new Set(words(cn(CONTROL, "h-control touch:h-touch")));
  for (const c of control) assert.ok(merged.has(c), `cn dropped ${c} from CONTROL`);
  // The select's trigger matches the text fields.
  const select = source("components/ui/Select.tsx");
  for (const c of ["border-line-field", "focus-visible:shadow-[0_0_0_1px_var(--focus)]", "focus-visible:ring-(--focus-halo)", "data-[state=open]:ring-(--focus-halo)", "aria-[invalid=true]:ring-(--danger-halo)"]) {
    assert.ok(select.includes(c), `Select's trigger lacks ${c}`);
  }
});
