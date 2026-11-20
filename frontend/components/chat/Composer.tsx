"use client";

import { ArrowUp, BarChart3, BookmarkPlus, Check, ChevronDown, Cpu, FileText, Image as ImageIcon, Library, Link2, Mic, MicOff, MonitorPlay, Music, Paperclip, Sparkles, Square, SquarePen, Video as VideoIcon, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, useDeferredValue, type ReactNode } from "react";
import type { ChatState } from "@/lib/chat-state";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { isLongPaste, isSendKey, livePastes, removePaste } from "@/lib/composer";
import { loadDraft, saveDraft } from "@/lib/drafts";
import { useMediaQuery } from "@/lib/use-media-query";
import { useT } from "@/lib/use-i18n";
import { MAX_SKILLS_PER_MESSAGE, suggestSkills, type SkillSummary } from "@/lib/skills";
import { optionName, slashOptions, slashQuery, type SlashCommandId, type SlashOption } from "@/lib/slash-commands";
import { canRecord, dictationProblem, micProblem, type DictationProblem } from "@/lib/dictation";
import { BUTTON_BASE, Button, VARIANTS } from "@/components/ui/Button";
import { SELECTED_OPTION } from "@/components/ui/control-styles";
import { Spinner } from "@/components/ui/Spinner";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { Tooltip } from "@/components/ui/Tooltip";
import { PendingAttachments } from "./Attachments";
import { COLUMN_CONTENT } from "./column";

const MAX_HEIGHT_PX = 200;

// Below Tailwind's sm the box is one row (design: MobileChat.html).
const PHONE = "(max-width: 639px)";
// The phone's round send and stop: the primary button's gradient, sheen and press, and its grey
// disabled look (never a fade), as a 44 px disc.
const PHONE_ROUND = cn(BUTTON_BASE, VARIANTS.primary, "size-11 rounded-full p-0");

// Each command's icon in the slash list (lib/slash-commands.ts); a skill shows the skills sparkle.
const COMMAND_ICONS: Record<SlashCommandId, LucideIcon> = {
  new: SquarePen,
  model: Cpu,
  computer: MonitorPlay,
  usage: BarChart3,
  skills: Library,
  stop: Square,
};

// The server said it has no local dictation (503): that holds for the rest of this page's life, so
// every message box after it says so instead of recording again.
let dictationMissing = false;

const UPLOAD_CATEGORIES = [
  {
    id: "documents",
    label: "chatPage.attach.document",
    icon: FileText,
    accept: ".pdf,.docx,.doc,.xlsx,.xls,.pptx,.txt,.md,.csv,.tsv,.json,.log,.yaml,.yml,.xml,.html,.css,.js,.ts,.tsx,.py,.sh,.sql,.toml,.ini,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/msword,application/vnd.ms-excel",
  },
  {
    id: "images",
    label: "chatPage.attach.image",
    icon: ImageIcon,
    accept: "image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp",
  },
  {
    id: "videos",
    label: "chatPage.attach.video",
    icon: VideoIcon,
    accept: "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.mkv",
  },
  {
    id: "audio",
    label: "chatPage.attach.audio",
    icon: Music,
    accept: "audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm",
  },
];

// The message box (design: Chat.html): chips on top (files, an audio link, pasted blocks, the skills
// picked for this message), the text, and a bar with the paperclip menu (files by kind, an audio or
// podcast link, pick skills, save as skill), the "Type / for commands" hint, the model and effort,
// dictation and Send or Stop. "/" opens a list above the box (lib/slash-commands.ts): the commands
// the chat can run now (`commands`), then the agent's skills; a skill's name wins over a command's.
// Files are dropped on the whole column (FileDrop.tsx), not only here.
// Enter sends, Shift+Enter adds a line, and Enter during IME composition does neither. On a phone
// it is one row with a hairline border (design: MobileChat.html): the paperclip, the text at 16 px
// (so the page does not zoom), dictation and a round Send; the model moves to the header's More menu.
export function Composer({
  value,
  onChange,
  onSend,
  sending,
  blockedReason,
  blockedAction,
  error,
  running,
  workingMode = null,
  stopping,
  onStop,
  files = [],
  onAddFiles,
  onRemoveFile,
  attachNotice = null,
  focusRequested = false,
  onFocused,
  skills,
  chosenSkills = [],
  onToggleSkill,
  onSaveAsSkill,
  draftKey = null,
  state,
  modelSwitch,
  above,
  placeholder,
  onAudioLink,
  audioLink = null,
  commands = {},
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  // Why a message cannot be sent right now (a turn is running, the session is
  // broken, ...). Null when it can.
  blockedReason: string | null;
  // A way to clear the block, such as signing the engine in (shown while the box is blocked).
  blockedAction?: { label: string; onClick: () => void } | null;
  error: string | null;
  // An answer is being written: the button becomes Stop.
  running: boolean;
  // While running, text is steered into the live turn or queued for the next one.
  workingMode?: "steer" | "queue" | null;
  // Stop was pressed and the answer has not ended yet.
  stopping: boolean;
  onStop: () => void;
  // Files chosen for the next message (docs/EVERYDAY.md). Without onAddFiles
  // the composer offers no attachments.
  files?: File[];
  onAddFiles?: (files: File[]) => void;
  onRemoveFile?: (index: number) => void;
  // Why an attachment was refused or cannot be sent, if anything.
  attachNotice?: string | null;
  // New chat asks for the box to take focus; onFocused clears the request.
  focusRequested?: boolean;
  onFocused?: () => void;
  // The agent's skills. With onToggleSkill the box offers a picker and `/name` completion;
  // chosen ones are sent with the next message only. A skill never starts on its own.
  skills?: SkillSummary[];
  chosenSkills?: string[];
  onToggleSkill?: (name: string) => void;
  // Opens the skill editor seeded from this conversation. Sends and saves nothing.
  onSaveAsSkill?: () => void;
  // Identifies the conversation (its id, or "new"). With it the unsent text is kept per
  // conversation and put back when you return. Without it nothing is stored.
  draftKey?: string | null;
  // The chat's state (lib/chat-state.ts), shared with the header pill so the two always agree:
  // waiting shows Send (a message is queued until the card is answered; Deny on the card ends the
  // wait), working shows Stop, idle shows Send. Defaults from `running` alone.
  state?: ChatState;
  // The engine, model and effort for this chat ("Opus · High"); opens the model dialog.
  modelSwitch?: { label: string; onClick: () => void; disabled: boolean };
  // Docked above the box, in the same column (the waiting approval card).
  above?: ReactNode;
  // What the empty box says ("Message Atlas"); a reason the box is blocked comes first.
  placeholder?: string;
  // Opens the audio or podcast link dialog, from the paperclip menu.
  onAudioLink?: () => void;
  // The audio link the next message carries, as a chip that opens the dialog again or removes it.
  audioLink?: { label: string; onEdit: () => void; onRemove: () => void } | null;
  // The slash commands the chat can run now, each with what it does; one that is missing is not
  // offered (lib/slash-commands.ts).
  commands?: Partial<Record<SlashCommandId, () => void>>;
}) {
  const t = useT();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const menuId = useId();
  // Long pasted blocks show as a chip; the text stays in the box so Send still includes it.
  const [pasted, setPasted] = useState<{ key: string | null; list: string[] }>({ key: draftKey, list: [] });
  const latestValue = useRef(value);
  useEffect(() => { latestValue.current = value; }, [value]);
  const [dictationError, setDictationError] = useState<DictationProblem | null>(null);
  const [dictationOff, setDictationOff] = useState(dictationMissing);
  const chips = pasted.key === draftKey ? livePastes(value, pasted.list) : [];
  const setPastes = (update: (all: string[]) => string[]) => setPasted({ key: draftKey, list: update(pasted.key === draftKey ? pasted.list : []) });
  // Drafts: put the saved text back when the conversation changes, then keep saving edits.
  // `restored` stops the old text being written under the new key before it is swapped.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    restored.current = draftKey;
    const saved = loadDraft(draftKey);
    if (draftKey && saved) onChange(saved);
    // Only a change of conversation restores; later edits flow through `value`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => {
    if (draftKey && restored.current === draftKey) saveDraft(draftKey, value);
  }, [draftKey, value]);
  const [menu, setMenu] = useState({ context: "", index: 0, dismissed: false });
  const enabledSkills = (skills ?? []).filter((s) => s.enabled);
  const commandIds = (Object.keys(commands) as SlashCommandId[]).filter((id) => typeof commands[id] === "function");
  // Skills can be picked while nothing runs and the message has room for one more.
  const pickable = onToggleSkill && !running && chosenSkills.length < MAX_SKILLS_PER_MESSAGE
    ? enabledSkills.filter((s) => !chosenSkills.includes(s.name))
    : [];
  const options: SlashOption<SkillSummary>[] = slashOptions(value, { commands: commandIds, skills: pickable, skillNames: enabledSkills.map((s) => s.name) });
  const query = slashQuery(value);
  // Skills whose trigger phrase appears in the draft: offered as chips, never picked or run for the person.
  const deferredValue = useDeferredValue(value);
  const suggested = onToggleSkill && !sending && !running && deferredValue.trim().length >= 3 && !deferredValue.startsWith("/")
    && enabledSkills.some((s) => (s.triggers?.length ?? 0) > 0)
    ? suggestSkills(deferredValue, enabledSkills, chosenSkills) : [];
  // A changed query or available list starts at the first result, even after Escape.
  const menuContext = JSON.stringify([value, options.map(optionName)]);
  const activeIndex = menu.context === menuContext ? Math.min(menu.index, Math.max(0, options.length - 1)) : 0;
  const slashOpen = focused && !sending && !pickerOpen && (commandIds.length > 0 || !!onToggleSkill) && query !== null
    && !(menu.context === menuContext && menu.dismissed);
  const activeOption = slashOpen && options.length > 0 ? `${menuId}-${activeIndex}` : undefined;
  const dismissMenu = () => setMenu({ context: menuContext, index: activeIndex, dismissed: true });
  const pick = (name: string) => {
    if (sending || running || (!chosenSkills.includes(name) && chosenSkills.length >= MAX_SKILLS_PER_MESSAGE)) return;
    onToggleSkill?.(name);
    onChange("");
    box.current?.focus();
  };
  // A command runs and leaves the box empty; what it opens (a dialog, a panel) takes it from there.
  const choose = (option: SlashOption<SkillSummary>) => {
    if (option.kind === "skill") return pick(option.skill.name);
    onChange("");
    commands[option.command.id]?.();
  };
  // Nothing matches: say why (the skill limit, no skills at all, or no such name).
  const noMatch = onToggleSkill && chosenSkills.length >= MAX_SKILLS_PER_MESSAGE && enabledSkills.some((s) => !chosenSkills.includes(s.name) && s.name.startsWith(query ?? ""))
    ? t("composer.skillsLimitReached", { max: MAX_SKILLS_PER_MESSAGE })
    : commandIds.length === 0 && enabledSkills.length === 0
      ? t("composer.noEnabledSkills")
      : t("composer.slash.noMatch", { query: query ?? "" });
  const commandOptions = options.flatMap((option, index) => (option.kind === "command" ? [{ option, index }] : []));
  const skillOptions = options.flatMap((option, index) => (option.kind === "skill" ? [{ option, index }] : []));

  useEffect(() => {
    if (!focusRequested) return;
    box.current?.focus();
    onFocused?.();
  }, [focusRequested, onFocused]);

  // Grows with the text up to a limit.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  const triggerUploadCategory = (acceptPattern: string) => {
    if (!picker.current) return;
    picker.current.accept = acceptPattern;
    picker.current.click();
  };

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startRecording = async () => {
    setDictationError(null);
    if (dictationOff) { setDictationError("composer.mic.unavailable"); return; }
    if (!canRecord()) { setDictationError("composer.mic.insecure"); return; }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      setDictationError(micProblem(err));
      return;
    }
    try {
      audioChunksRef.current = [];
      const mimeType = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const chunks = audioChunksRef.current;
        if (chunks.length === 0) {
          setRecording(false);
          setTranscribing(false);
          return;
        }
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        if (blob.size === 0) {
          setRecording(false);
          setTranscribing(false);
          return;
        }

        setTranscribing(true);
        setDictationError(null);
        try {
          const res = await api.dictateAudio(blob, "recording.webm");
          const text = res.text?.trim();
          if (text) {
            const current = latestValue.current;
            onChange(current.trim() ? `${current.trim()} ${text}` : text);
          }
        } catch (err) {
          const problem = dictationProblem(err);
          if (problem === "composer.mic.unavailable") {
            dictationMissing = true;
            setDictationOff(true);
          }
          setDictationError(problem);
        } finally {
          setTranscribing(false);
          setRecording(false);
          box.current?.focus();
        }
      };

      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((sec) => sec + 1);
      }, 1000);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setDictationError("chatPage.dictationFailed");
      setRecording(false);
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    audioChunksRef.current = [];
    if (mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = () => {
          mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
        };
        mediaRecorderRef.current.stop();
      }
    }
    setRecording(false);
    setTranscribing(false);
    setRecordSeconds(0);
  };

  const phone = useMediaQuery(PHONE, false);
  const canSend = !sending && blockedReason === null && value.trim() !== "";
  const shown: ChatState = state ?? (running ? "working" : "idle");
  // While a card waits the box reads as usual ("Message Atlas"): what is sent then waits for the
  // answer, as Send's hint says.
  const shownPlaceholder = blockedReason
    ?? (shown === "working" && workingMode === "steer" ? t("composer.steerPlaceholder")
      : shown === "working" && workingMode === "queue" ? t("composer.queuePlaceholder")
      : placeholder ?? t("composer.placeholder"));
  const sendTitle = sending ? t("composer.sending") : canSend ? (shown === "waiting" && workingMode === "queue" ? t("composer.queueHint") : shown === "waiting" && workingMode === "steer" ? t("composer.steerHint") : t("composer.sendHint")) : (blockedReason ?? t("composer.enterMessageHint"));

  // The pieces of the box, laid out below as one row (a phone) or as the text over a bar.
  const textarea = (
    <textarea
      ref={box}
      value={value}
      onChange={(e) => {
        setMenu({ context: "", index: 0, dismissed: false });
        onChange(e.target.value);
      }}
      onFocus={() => {
        setFocused(true);
        setMenu({ context: "", index: 0, dismissed: false });
      }}
      onBlur={() => { setFocused(false); dismissMenu(); }}
      aria-autocomplete={commandIds.length > 0 || onToggleSkill ? "list" : undefined}
      aria-haspopup={commandIds.length > 0 || onToggleSkill ? "listbox" : undefined}
      aria-controls={activeOption ? menuId : undefined}
      aria-activedescendant={activeOption}
      onPaste={(e) => {
        const pasted = Array.from(e.clipboardData.files);
        if (pasted.length === 0) {
          const text = e.clipboardData.getData("text");
          if (isLongPaste(text) && !sending) {
            e.preventDefault();
            const el = e.currentTarget;
            const at = el.selectionStart;
            onChange(value.slice(0, at) + text + value.slice(el.selectionEnd));
            setPastes((all) => [...all, text]);
          }
          return;
        }
        if (!onAddFiles) return;
        e.preventDefault();
        if (!running) onAddFiles(pasted);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
        if (slashOpen && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && options.length > 0) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const index = (activeIndex + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            setMenu({ context: menuContext, index, dismissed: false });
            document.getElementById(`${menuId}-${index}`)?.scrollIntoView({ block: "nearest" });
            return;
          }
          if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            choose(options[activeIndex]);
            return;
          }
        }
        if (e.key === "Escape" && (slashOpen || pickerOpen)) {
          e.preventDefault();
          e.stopPropagation();
          dismissMenu();
          setPickerOpen(false);
          return;
        }
        if (isSendKey({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, keyCode: e.nativeEvent.keyCode })) {
          e.preventDefault();
          if (canSend) onSend();
        }
      }}
      rows={1}
      placeholder={shownPlaceholder}
      aria-label={t("composer.label")}
      className={cn(
        // 16 px below sm, or a phone zooms the page when the box takes focus.
        "block w-full max-h-52 min-h-11 resize-none bg-transparent text-lead text-ink outline-none [scrollbar-width:none] placeholder:text-faint focus-visible:outline-none sm:text-body [&::-webkit-scrollbar]:hidden",
        phone ? "px-1 py-2.5 leading-6" : "p-0",
      )}
    />
  );
  const attachControls = (
    <>
      {onAddFiles && (
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-hidden
          tabIndex={-1}
          accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.wav,.mp3,.m4a,.ogg,.flac,.webm,image/png,image/jpeg,image/gif,image/webp,.mp4,.mov,.txt,.md,.csv,.tsv,.json,.log,.yaml,.yml,.xml,.html,.css,.js,.ts,.tsx,.py,.sh,.sql,.toml,.ini"
          onChange={(e) => {
            onAddFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      )}
      {(onAddFiles || onAudioLink || onToggleSkill || onSaveAsSkill) && (
        <Menu
          open={attachMenuOpen}
          onOpenChange={setAttachMenuOpen}
          side="top"
          align="start"
          className="w-56"
          trigger={
            <button
              type="button"
              onClick={() => { dismissMenu(); setPickerOpen(false); }}
              disabled={sending || running}
              aria-label={t("chatPage.attachMenu")}
              title={attachMenuOpen ? t("chatPage.closeMenu") : t("composer.attach")}
              className={cn(
                "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-field text-muted transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:size-11",
                // On a phone (design: MobileChat.html) a 44px button with a 20px glyph in ink.
                phone && "size-11 text-ink",
                attachMenuOpen && "bg-hover text-ink",
              )}
            >
              <Paperclip size={phone ? 20 : 16} strokeWidth={1.7} aria-hidden="true" />
            </button>
          }
        >
          {onAddFiles && UPLOAD_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <MenuItem key={cat.id} onSelect={() => triggerUploadCategory(cat.accept)} icon={<Icon size={15} className="text-muted" />}>
                {t(cat.label)}
              </MenuItem>
            );
          })}
          {onAudioLink && <MenuItem onSelect={onAudioLink} icon={<Link2 size={15} className="text-muted" />}>{t("chatPage.audioLinkItem")}</MenuItem>}
          {(onToggleSkill || onSaveAsSkill) && (onAddFiles || onAudioLink) && <MenuSeparator />}
          {onToggleSkill && (
            <MenuItem onSelect={() => { dismissMenu(); setPickerOpen(true); }} icon={<Sparkles size={15} className="text-muted" />}>
              {t("composer.pickSkillsButton")}
            </MenuItem>
          )}
          {onSaveAsSkill && <MenuItem onSelect={onSaveAsSkill} icon={<BookmarkPlus size={15} className="text-muted" />}>{t("composer.saveSkill")}</MenuItem>}
        </Menu>
      )}
    </>
  );
  const recordTime = `${Math.floor(recordSeconds / 60)}:${String(recordSeconds % 60).padStart(2, "0")}`;
  const micControl = (
    recording ? (
      // Recording: a red dot (it breathes only with motion on), the time, then Done and Cancel.
      <div title={t("composer.mic.recording", { time: recordTime })} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-danger-bg pl-3 pr-1 text-xs font-medium text-danger-on touch:h-11">
        <span aria-hidden="true" className="size-2 rounded-full bg-danger motion-safe:animate-pulse" />
        <span className="tabular-nums">{recordTime}</span>
        <button
          type="button"
          onClick={stopRecording}
          className="ml-0.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-danger-fill text-white press hover:brightness-110"
          title={t("chatPage.finishDictation")}
          aria-label={t("chatPage.finishDictation")}
        >
          <Check size={14} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={cancelRecording}
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-danger-on press hover:bg-danger/15"
          title={t("chatPage.cancelDictation")}
          aria-label={t("chatPage.cancelDictation")}
        >
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    ) : transcribing ? (
      <div className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-inset px-3 text-xs text-muted touch:h-11">
        <Spinner size={13} label="" className="text-accent-text" />
        <span>{t("chatPage.transcribing")}</span>
      </div>
    ) : (
      !running && (
        // The server has no dictation: the microphone stays (so the reason can be found again) but is
        // struck through, and pressing it says why instead of recording.
        <Tooltip content={dictationOff ? t("composer.mic.unavailable") : t("chatPage.dictateHint")}>
          <button
            type="button"
            onClick={startRecording}
            disabled={sending}
            aria-label={dictationOff ? t("composer.mic.unavailable") : t("chatPage.dictate")}
            className={cn(
              "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-field transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:size-11",
              dictationOff ? "text-faint" : "text-muted",
              phone && "size-11",
            )}
          >
            {dictationOff ? <MicOff size={phone ? 20 : 16} strokeWidth={1.7} aria-hidden="true" /> : <Mic size={phone ? 20 : 16} strokeWidth={1.7} aria-hidden="true" />}
          </button>
        </Tooltip>
      )
    )
  );
  const sendControl = phone ? (
    shown === "working" ? (
      <>
        {workingMode && (
          <Tooltip content={workingMode === "steer" ? t("composer.steerHint") : t("composer.queueHint")}>
            <span>
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                aria-label={workingMode === "steer" ? t("composer.steerHint") : t("composer.queueHint")}
                className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint"
              >
                <ArrowUp size={18} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </span>
          </Tooltip>
        )}
        <button
          type="button"
          onClick={onStop}
          disabled={stopping}
          aria-label={stopping ? t("composer.stoppingLabel") : t("composer.stopGenerating")}
          className={PHONE_ROUND}
        >
          <Square size={14} aria-hidden="true" className="fill-current" />
        </button>
      </>
    ) : (
      <button
        type="button"
        onClick={onSend}
        disabled={!canSend}
        aria-label={t("composer.sendMessage")}
        title={sendTitle}
        className={PHONE_ROUND}
      >
        <ArrowUp size={18} strokeWidth={1.7} aria-hidden="true" />
      </button>
    )
  ) : (
    shown === "working" ? (
      <>
        {workingMode && (
          <Tooltip content={workingMode === "steer" ? t("composer.steerHint") : t("composer.queueHint")}>
            <span>
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                aria-label={workingMode === "steer" ? t("composer.steerHint") : t("composer.queueHint")}
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-field text-muted transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:size-11"
              >
                <ArrowUp size={16} aria-hidden="true" />
              </button>
            </span>
          </Tooltip>
        )}
        <Button
          variant="primary"
          onClick={onStop}
          disabled={stopping}
          aria-label={stopping ? t("composer.stoppingLabel") : t("composer.stopGenerating")}
          title={stopping ? t("composer.stopping") : t("composer.stopGenerating")}
          icon={<Square size={12} aria-hidden="true" className="fill-current" />}
        >
          {t("composer.stop")}
        </Button>
      </>
    ) : (
      <Button
        variant="primary"
        onClick={onSend}
        disabled={!canSend}
        aria-label={t("composer.sendMessage")}
        title={sendTitle}
        icon={<ArrowUp size={15} aria-hidden="true" />}
      >
        {t("composer.send")}
      </Button>
    )
  );

  return (
    <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {/* The transcript's column (./column.ts), so the box, the docked card and the text line up. */}
      <div className={COLUMN_CONTENT}>
        {above}
        {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
        {attachNotice && <p role="status" className="mb-2 text-sm text-warning">{attachNotice}</p>}
        <div className="relative">
        {/* The slash list floats above the box (glass, like the app's menus): the commands this chat
            can run now, then the skills, each group named; Up and Down move, Enter or Tab chooses,
            Escape closes. The text box keeps focus throughout (aria-activedescendant). */}
        {slashOpen && options.length > 0 && (
          <div
            id={menuId}
            role="listbox"
            aria-label={t("composer.slash.label")}
            className="absolute inset-x-0 bottom-full z-20 mb-2 flex max-h-[min(20rem,45dvh)] animate-pop-in flex-col gap-0.5 overflow-y-auto rounded-card glass-strong p-1.5 text-ink"
          >
            {[
              { key: "commands", label: t("composer.slash.commands"), rows: commandOptions },
              { key: "skills", label: t("composer.skills"), rows: skillOptions },
            ].filter((group) => group.rows.length > 0).map((group, groupIndex, groups) => (
              <div key={group.key} role="group" aria-label={group.label} className={cn("flex flex-col gap-0.5", groupIndex > 0 && "mt-1 border-t border-line pt-1.5")}>
                {groups.length > 1 && <p role="presentation" className="px-2 pb-0.5 pt-1 text-2xs font-medium uppercase tracking-[0.06em] text-faint">{group.label}</p>}
                {group.rows.map(({ option, index }) => {
                  const Icon = option.kind === "command" ? COMMAND_ICONS[option.command.id] : Sparkles;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={`${option.kind}:${optionName(option)}`}
                      id={`${menuId}-${index}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setMenu({ context: menuContext, index, dismissed: false })}
                      onClick={() => choose(option)}
                      className={cn("flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left touch:py-2.5", active ? SELECTED_OPTION : "hover:bg-hover")}
                    >
                      <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-field", active ? "bg-raised text-accent-text shadow-1" : "bg-inset text-muted")}>
                        <Icon size={15} strokeWidth={1.7} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className={cn("truncate font-mono text-label font-medium", !active && "text-ink")}>/{optionName(option)}</span>
                        <span className="truncate text-xs text-muted">{option.kind === "command" ? t(option.command.label) : option.skill.description}</span>
                      </span>
                      {active && <kbd aria-hidden="true" className="hidden shrink-0 rounded-xs border border-line bg-raised px-1.5 font-sans text-2xs text-muted sm:inline">↵</kbd>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {slashOpen && options.length === 0 && (
          <p role="status" className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-card glass-strong px-3 py-2.5 text-xs text-muted">{noMatch}</p>
        )}
        <div
          className={cn(
            // A floating panel in the glass material (glass-strong: the hint and the chips are small
            // text), with its light edge and soft shadow and no border, on a phone too, where it is a
            // pill. It is pinned below the transcript, so only the plain page is ever behind it:
            // glass-solid keeps it solid and drops the blur, which would have nothing to frost (and
            // would be redone at every caret blink). The focus ring is the accent and adds to the
            // glass edge. The skill lists, chips and the transcribing chip inside stay solid.
            "flex flex-col glass-strong glass-solid transition-shadow duration-(--dur-fast) focus-within:ring-2 focus-within:ring-accent/40",
            phone ? "gap-1 rounded-chat p-1" : "gap-2 rounded-chat px-3.5 py-3",
          )}
        >
          {/* What the next message carries and the skill menus; on a phone, inset from the pill edge. */}
          <div className={cn("flex flex-col gap-2 empty:hidden", phone && "px-2.5 pt-2")}>
            {onRemoveFile && files.length > 0 && (
              <div>
                <PendingAttachments files={files} onRemove={onRemoveFile} disabled={sending} />
              </div>
            )}
            {audioLink && (
              <ul aria-label={t("chat.audioLink")} className="flex flex-wrap gap-1.5">
                <li className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-line bg-inset py-0.5 pl-0.5 pr-1 text-xs text-ink">
                  <button type="button" onClick={audioLink.onEdit} disabled={sending} aria-label={t("chatPage.audioChipEdit", { link: audioLink.label })} title={t("chatPage.audioChipEdit", { link: audioLink.label })} className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-full px-1.5 py-0.5 hover:bg-hover touch:min-h-8">
                    <Link2 size={12} aria-hidden="true" className="shrink-0 text-muted" />
                    <span className="truncate">{audioLink.label}</span>
                  </button>
                  <button type="button" disabled={sending} onClick={audioLink.onRemove} aria-label={t("chatPage.audioChipRemove")} className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-hover hover:text-ink touch:size-8">
                    <X size={12} aria-hidden="true" />
                  </button>
                </li>
              </ul>
            )}
            {chips.length > 0 && (
              <ul aria-label={t("composer.pastedList")} className="flex flex-wrap gap-1.5">
                {chips.map((text, i) => (
                  <li key={`${i}-${text.length}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-inset py-0.5 pl-2.5 pr-1 text-xs text-ink">
                    <span className="truncate" title={text.slice(0, 200)}>{t("composer.pasted", { count: text.length.toLocaleString() })}</span>
                    <button type="button" disabled={sending} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(removePaste(value, text)); setPastes((all) => all.filter((p) => p !== text)); }} aria-label={t("composer.removePasted")} className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-hover hover:text-ink touch:size-8">
                      <X size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {chosenSkills.length > 0 && onToggleSkill && (
              <ul aria-label={t("composer.skillsForMessage")} className="flex flex-wrap gap-1.5">
                {chosenSkills.map((name) => (
                  <li key={name} className="inline-flex max-w-full items-center gap-1 rounded-inner bg-accent-bg py-0.5 pl-2 pr-1 font-mono text-small font-medium text-accent-text">
                    <span className="truncate">/{name}</span>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onToggleSkill(name)} aria-label={t("composer.removeSkill", { name })} className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-inner text-current hover:bg-accent/15 touch:size-8">
                      <X size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {suggested.length > 0 && chosenSkills.length < MAX_SKILLS_PER_MESSAGE && onToggleSkill && (
              <ul aria-label={t("composer.skills")} className="flex flex-wrap gap-1.5">
                {suggested.map((sk) => (
                  <li key={sk.name} className="max-w-full">
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onToggleSkill(sk.name)} title={sk.description} className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border border-line bg-raised py-0.5 pl-2 pr-2.5 text-xs text-muted hover:bg-hover hover:text-ink">
                      <Sparkles size={12} aria-hidden="true" className="shrink-0 text-accent-text" />
                      <span className="truncate">{t("composer.useSkill", { name: sk.name })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pickerOpen && onToggleSkill && (
              <div role="group" aria-label={t("composer.pickSkillsButton")} className="max-h-48 overflow-y-auto rounded-field border border-line bg-raised text-sm shadow-md">
                {enabledSkills.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-muted">{t("composer.noEnabledSkills")}</p>
                ) : (
                  enabledSkills.map((s) => {
                    const on = chosenSkills.includes(s.name);
                    const full = !on && chosenSkills.length >= MAX_SKILLS_PER_MESSAGE;
                    return (
                      <label key={s.name} className={cn("flex min-w-0 items-start gap-2 px-3 py-1.5", full ? "opacity-50" : "cursor-pointer hover:bg-hover")}>
                        <input type="checkbox" className="mt-1" checked={on} disabled={full} onChange={() => onToggleSkill(s.name)} />
                        <span className="min-w-0">
                          <span className="block font-mono text-xs">/{s.name}</span>
                          <span className="block truncate text-xs text-muted">{s.description}</span>
                        </span>
                      </label>
                    );
                  })
                )}
                {enabledSkills.length > 0 && <p className="px-3 py-1 text-xs text-faint">{t("composer.skillsLimit", { max: MAX_SKILLS_PER_MESSAGE })}</p>}
              </div>
            )}
            {/* A phone has no bar to hold Close skills (and no Escape key), so it sits under the list. */}
            {phone && pickerOpen && onToggleSkill && (
              <button type="button" onClick={() => setPickerOpen(false)} className="inline-flex h-touch shrink-0 cursor-pointer items-center gap-1 self-start rounded-field bg-accent-bg px-2 text-small font-medium text-accent-text hover:opacity-90">
                {t("chatPage.closeSkills")}
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          {phone ? (
            // One row: the paperclip, the text, dictation and a round Send.
            <div className="flex items-end gap-1">
              {attachControls}
              <div className="relative min-w-0 flex-1">{textarea}</div>
              {micControl}
              {sendControl}
            </div>
          ) : (
            <>
              <div className="relative w-full">{textarea}</div>

              {/* The bar: the paperclip menu and the hint; the model, dictation and Send or Stop. */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {attachControls}
                  {pickerOpen && onToggleSkill && (
                    <button type="button" onClick={() => setPickerOpen(false)} className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-field bg-accent-bg px-2 text-small font-medium text-accent-text hover:opacity-90 touch:h-touch">
                      {t("chatPage.closeSkills")}
                      <X size={12} aria-hidden="true" />
                    </button>
                  )}
                  {(commandIds.length > 0 || onToggleSkill) && !pickerOpen && (
                    <span className="hidden truncate text-small text-faint sm:inline">{t(commandIds.length > 0 ? "composer.slash.hint" : "composer.skillsHint")}</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {modelSwitch && (
                    <button
                      type="button"
                      onClick={modelSwitch.onClick}
                      disabled={modelSwitch.disabled}
                      aria-label={t("composer.model", { label: modelSwitch.label })}
                      title={t("composer.model", { label: modelSwitch.label })}
                      className="inline-flex h-control max-w-48 min-w-0 cursor-pointer items-center gap-1 rounded-field px-2.5 text-label font-medium text-muted transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:h-touch"
                    >
                      <span className="truncate">{modelSwitch.label}</span>
                      <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
                    </button>
                  )}
                  {micControl}
                  {sendControl}
                </div>
              </div>
            </>
          )}
        </div>
        </div>
        {blockedAction && blockedReason && (
          <div className="mt-2 px-3">
            {/* Secondary: the one primary action in view stays the box's own Send (or the card's). */}
            <Button size="sm" onClick={blockedAction.onClick}>{blockedAction.label}</Button>
          </div>
        )}
        {dictationError && (
          // Why voice typing did not start or finish, in words; closes with its own button.
          <p role="alert" className="mt-2 flex items-start gap-2 px-3 text-xs text-muted">
            <MicOff size={14} strokeWidth={1.7} aria-hidden="true" className="mt-0.5 shrink-0 text-faint" />
            <span className="min-w-0 flex-1">{t(dictationError)}</span>
            <button type="button" onClick={() => setDictationError(null)} aria-label={t("common.close")} title={t("common.close")} className="-my-0.5 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-faint hover:bg-hover hover:text-ink touch:size-8">
              <X size={12} aria-hidden="true" />
            </button>
          </p>
        )}
        {blockedReason && value.trim() !== "" && <p className="mt-1.5 px-3 text-xs text-muted">{blockedReason}</p>}
      </div>
    </div>
  );
}
