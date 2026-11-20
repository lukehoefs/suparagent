// What to tell the person when voice typing cannot start or finish (the message box's microphone,
// components/chat/Composer.tsx), as an i18n key. Pure, so node tests load it.
//
// Two places it can fail:
// - the browser: no recorder (an http page, an old browser), the microphone refused or missing, or
//   held by another app (getUserMedia's DOMException names);
// - the server: POST /threads/audio/dictate answers 503 dictation_unavailable when local Whisper is
//   not installed there. That will not change by trying again, so the box remembers it and the
//   microphone then says so instead of recording.

export type DictationProblem =
  | "composer.mic.insecure"
  | "composer.mic.blocked"
  | "composer.mic.missing"
  | "composer.mic.busy"
  | "composer.mic.unavailable"
  | "chatPage.dictationFailed";

/** Why the microphone could not be opened, from getUserMedia's error. */
export function micProblem(error: unknown): DictationProblem {
  const name = (error as { name?: unknown } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "composer.mic.blocked";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "composer.mic.missing";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "composer.mic.busy";
  return "chatPage.dictationFailed";
}

/** Why a recording was not turned into text, from the dictation request's error. */
export function dictationProblem(error: unknown): DictationProblem {
  const failure = error as { status?: unknown; code?: unknown } | null;
  if (failure?.code === "dictation_unavailable" || failure?.status === 503) return "composer.mic.unavailable";
  return "chatPage.dictationFailed";
}

/** Whether this browser can record at all (a secure page with a microphone API and MediaRecorder). */
export function canRecord(scope: { navigator?: { mediaDevices?: { getUserMedia?: unknown } }; MediaRecorder?: unknown } = globalThis): boolean {
  return typeof scope.navigator?.mediaDevices?.getUserMedia === "function" && typeof scope.MediaRecorder === "function";
}
