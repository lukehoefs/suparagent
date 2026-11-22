"use client";

// The whole conversation column takes dropped files (not only the message box): dragging files over
// it shows one calm overlay that says what will happen, and dropping adds them to the next message
// through the same check as the paperclip (ChatApp's addFiles: kinds, sizes, at most 8). While an
// answer is running files cannot be added (as with paste), so the overlay says when they can and the
// drop does nothing.
import { Clock, FileUp } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/cn";
import { MAX_ATTACHMENTS } from "@/lib/everyday";
import { useT } from "@/lib/use-i18n";

const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");

type DropHandlers = {
  onDragEnter?: (event: DragEvent) => void;
  onDragOver?: (event: DragEvent) => void;
  onDragLeave?: (event: DragEvent) => void;
  onDrop?: (event: DragEvent) => void;
};

/** Handlers for the drop area and whether files are over it. No `onFiles`: the area takes nothing. */
export function useFileDrop({ onFiles, blocked }: { onFiles?: (files: File[]) => void; blocked: boolean }): { over: boolean; handlers: DropHandlers } {
  const [over, setOver] = useState(false);
  // Enter and leave fire for every child crossed; the overlay goes only when the last one is left.
  const depth = useRef(0);
  if (!onFiles) return { over: false, handlers: {} };
  return {
    over,
    handlers: {
      onDragEnter: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setOver(true);
      },
      onDragOver: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = blocked ? "none" : "copy";
      },
      onDragLeave: (event) => {
        if (!carriesFiles(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      },
      onDrop: (event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setOver(false);
        if (!blocked) onFiles(Array.from(event.dataTransfer.files));
      },
    },
  };
}

// Laid over the column while files are dragged over it. Mouse-only (a screen reader attaches through
// the paperclip menu), so it is hidden from assistive tech and lets every pointer event through.
export function DropOverlay({ blocked }: { blocked: boolean }) {
  const t = useT();
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-3 z-30 flex animate-fade-in items-center justify-center sm:inset-4">
      <div
        className={cn(
          "absolute inset-0 rounded-panel border-2 border-dashed glass-strong",
          blocked ? "border-line-strong" : "border-accent/70",
        )}
      />
      <div className="relative flex max-w-xs flex-col items-center gap-2 px-6 text-center">
        <span className={cn("grid size-12 place-items-center rounded-full", blocked ? "bg-hover text-muted" : "bg-accent-bg text-accent-text")}>
          {blocked ? <Clock size={22} strokeWidth={1.7} /> : <FileUp size={22} strokeWidth={1.7} />}
        </span>
        <p className="text-title text-ink">{blocked ? t("composer.drop.busy") : t("composer.drop.title")}</p>
        {!blocked && <p className="text-small text-muted">{t("composer.drop.limit", { max: MAX_ATTACHMENTS })}</p>}
      </div>
    </div>
  );
}
