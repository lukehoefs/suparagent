import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Short facts in a row, "a · b · c", that wrap without a line starting or ending on a dot: every
// item carries its 12 px dot in front, and the row is pulled 12 px left inside a box that clips, so
// the dot of whichever item starts a line falls outside the box. Pass `className` "inline-block" (and
// an alignment) to set it inside a sentence.
export function DotList({ items, className, itemClassName }: { items: ReactNode[]; className?: string; itemClassName?: string }) {
  return (
    <span className={cn("block overflow-hidden", className)}>
      <span className="-ml-3 flex flex-wrap">
        {items.map((item, index) => (
          <span key={index} className={cn("min-w-0 before:inline-block before:w-3 before:text-center before:content-['·']", itemClassName)}>
            {item}
          </span>
        ))}
      </span>
    </span>
  );
}
