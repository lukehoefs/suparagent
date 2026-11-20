"use client";

// A cloud computer's screen as a picture, read about every 10 s while `active`, the tab is visible
// and (when a target is given) the target is on screen. Returns an object URL the hook revokes
// itself, or null when there is no picture or it is not active. A thin wrapper over
// useScreenPicture (same file folder), which ComputerCard and LiveComputerPanel predate: the last
// picture now shows at once on a remount and stays through a failed read.
import type { RefObject } from "react";
import { useScreenPicture } from "./useScreenPicture";

export function useRemoteScreenshot(computerId: number, active: boolean, target?: RefObject<Element | null>): string | null {
  const { url } = useScreenPicture({ source: "remote", id: computerId, active, target });
  return active ? url : null;
}
