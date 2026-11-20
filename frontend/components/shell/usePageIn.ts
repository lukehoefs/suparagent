"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

// The page-in animation (app/globals.css: opacity and 4 px, 160 ms; the reduced-motion rule there
// shortens it to nothing). A class name Tailwind sees here and on the elements that start with it.
export const PAGE_IN = "animate-page-in";

/**
 * Eases the element in again whenever `key` changes, without remounting it or anything inside it
 * (a page's state, the Settings frame): the class is taken off and put back, which starts the CSS
 * animation over. An element that also eases in when it first mounts carries PAGE_IN in its
 * className; one that should only ease in on later changes leaves it out, and this adds it then.
 * Keep the element's className a fixed string, so React never rewrites the class this adds.
 */
export function usePageIn<T extends HTMLElement>(key: string): RefObject<T | null> {
  const ref = useRef<T>(null);
  const shown = useRef(key);
  useLayoutEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    const element = ref.current;
    if (!element) return;
    element.classList.remove(PAGE_IN);
    // Reading the layout makes the browser drop the finished run, so putting the class back starts a new one.
    void element.offsetWidth;
    element.classList.add(PAGE_IN);
  }, [key]);
  return ref;
}
