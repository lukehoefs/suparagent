// The chat's one column (Phase 4 layout): the transcript, the docked approval card, the queued
// messages and the message box all line up on it. It fills the space beside the sidebar and the
// right-hand panel up to 65rem (1040 px, a 992 px content width inside its 24 px gutters), so a wide
// window has no dead gutters around a narrow strip. Inside it, prose keeps a readable 68ch measure
// (Markdown's max-w-measure) while tables, code and tool output take the full width.
//
// COLUMN is the transcript's own box (gutters included); COLUMN_CONTENT is the same edge for a block
// that brings its own gutters (the message box's px-3 / sm:px-6 wrapper).
export const COLUMN = "mx-auto w-full max-w-[65rem] px-4 sm:px-6";
export const COLUMN_CONTENT = "mx-auto w-full max-w-[62rem]";
