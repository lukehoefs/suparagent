// A routine's schedule said in plain English ("every weekday at 8am", "every 2 hours", "tomorrow
// at 3pm"), read into the editor's schedule draft (lib/routines.ts ScheduleDraft), and any draft
// said back in the reader's language (describeSchedule). Pure: no React, no network, so node tests
// load it. The server stays the judge: the editor still asks POST /routines/preview for the next
// runs before it saves, and the phrase itself is never stored.
//
// The phrase is read in English only (the field says so in every language); anything it cannot
// read whole is "not understood", never half-applied: a leftover word ("every weekday except
// holidays") makes the whole phrase unknown, so a schedule is never guessed.
import type { ScheduleKind } from "./api";
import { clockTime, scheduleWords, type Words } from "./agent-automation.ts";
import { scheduleSpec, type ScheduleDraft } from "./routines.ts";
import { weekdayName, WEEK_ORDER } from "./routines-page.ts";

/** Why a phrase could not become a schedule; each has its own hint (lib/locales/redesign-p6-extra.ts). */
export type PhraseProblem =
  | "unknown" // not a schedule this field can read
  | "time" // a time that does not exist (25:00, 13pm)
  | "range" // an interval outside 5 minutes to 7 days
  | "intervalTime" // an interval with a time of day ("every 2 hours at 9am")
  | "dayOfMonth" // a day of the month outside 1 to 31
  | "date" // a date that does not exist (Feb 30)
  | "past" // a one-time run at a moment already gone
  | "whichDay"; // "weekly" without the day

/** The fields of the draft a phrase sets; the rest of the draft stays as it was. */
export type SchedulePatch = Partial<Omit<ScheduleDraft, "kind">> & { kind: ScheduleKind };

export type PhraseResult = { ok: true; patch: SchedulePatch } | { ok: false; problem: PhraseProblem };

export type PhraseContext = {
  // The routine's time zone (IANA): a one-time run is a wall-clock time there.
  timezone: string;
  // The draft's time ("09:00"), used when the phrase gives none ("every weekday", "tomorrow").
  time?: string;
  now?: Date;
};

// The server's interval limits (routine_schedule.py: every_minutes 5..10080).
export const INTERVAL_MIN = 5;
export const INTERVAL_MAX = 10080;

const DAY_WORDS: readonly (readonly [RegExp, number])[] = [
  [/^sun(?:day)?s?$/, 0],
  [/^mon(?:day)?s?$/, 1],
  [/^tue(?:s(?:day)?)?s?$|^tuesdays?$/, 2],
  [/^wed(?:s|nesday)?s?$/, 3],
  [/^thu(?:r(?:s(?:day)?)?)?s?$|^thursdays?$/, 4],
  [/^fri(?:day)?s?$/, 5],
  [/^sat(?:urday)?s?$/, 6],
];
const DAY = "(?:sundays?|sun|mondays?|mon|tuesdays?|tues|tue|wednesdays?|weds|wed|thursdays?|thurs|thur|thu|fridays?|fri|saturdays?|sat)";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)";

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, "forty-five": 45, "forty five": 45,
};
// Longer words first: "half an" before "an", "a quarter of an" before "a".
const COUNT = "(\\d+|half an?|half a|half|a half|a quarter of an?|quarter of an?|quarter|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty[- ]five)";

// Words that carry no meaning of their own once the rest is read.
const FILLER = new Set(["every", "each", "on", "at", "the", "and", "or", "of", "in", "a", "an", "from", "starting", "once", "only", "also", "run", "runs", "it", "please", "around", "about", "all", "by", "do", "repeat", "schedule", "this"]);

function dayOf(word: string): number | null {
  for (const [pattern, day] of DAY_WORDS) if (pattern.test(word)) return day;
  return null;
}

function countOf(word: string | undefined): number | null {
  if (word === undefined || word === "") return 1;
  if (/^\d+$/.test(word)) return Number(word);
  if (/^half/.test(word) || word === "a half") return 0.5;
  if (/quarter/.test(word)) return 0.25;
  return NUMBER_WORDS[word.replace(/\s+/g, " ")] ?? null;
}

function unitMinutes(unit: string): number {
  if (/^m/.test(unit)) return 1;
  if (/^h/.test(unit)) return 60;
  if (/^d/.test(unit)) return 1440;
  return 10080; // weeks
}

const pad = (value: number) => String(value).padStart(2, "0");

// The wall-clock parts of `at` in `timeZone` (UTC when the zone is unknown).
function zonedParts(at: Date, timeZone: string): { y: number; mo: number; d: number; h: number; mi: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  } catch {
    return zonedParts(at, "UTC");
  }
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return { y: part("year"), mo: part("month"), d: part("day"), h: part("hour"), mi: part("minute") };
}

// A calendar day moved by `days`, as y-m-d.
function addDays(y: number, mo: number, d: number, days: number): { y: number; mo: number; d: number } {
  const date = new Date(Date.UTC(y, mo - 1, d + days));
  return { y: date.getUTCFullYear(), mo: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

function validDate(y: number, mo: number, d: number): boolean {
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

const local = (y: number, mo: number, d: number, time: string) => `${y}-${pad(mo)}-${pad(d)}T${time}`;

// "1,2,3,4,5" as "1-5": runs of three or more days become ranges.
function cronDays(days: readonly number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return "*";
  const out: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1;
    out.push(j - i >= 2 ? `${sorted[i]}-${sorted[j]}` : sorted.slice(i, j + 1).join(","));
    i = j + 1;
  }
  return out.join(",");
}

type Read = {
  time?: { h: number; m: number };
  badTime?: boolean;
  minute?: number; // ":15", "on the hour": a minute past every hour
  days: Set<number>;
  daily?: boolean;
  weekly?: boolean;
  every?: { count: number; unit: number };
  monthly?: boolean;
  monthDay?: number;
  date?: { y?: number; mo: number; d: number };
  relDay?: number;
  nextDay?: number;
  inMinutes?: number;
};

/**
 * Reads a plain-English schedule. null for an empty phrase (nothing to read); otherwise the
 * draft fields it sets ({ok: true, patch}) or why it could not ({ok: false, problem}).
 */
export function parseSchedulePhrase(phrase: string, context: PhraseContext): PhraseResult | null {
  const original = phrase.trim();
  if (!original) return null;
  // A cron expression is taken as it is (five fields; the server checks it).
  if (/^[\d*/,-]+(\s+[\d*/,-]+){4}$/.test(original)) return { ok: true, patch: { kind: "cron", expression: original.replace(/\s+/g, " ") } };

  let s = ` ${original.toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/\b([ap])\.\s?m\.?/g, "$1m")
    .replace(/[!?;]+/g, " ")
    .replace(/\.(\s|$)/g, " ")
    .replace(/\s+/g, " ")} `;

  // Only by hand.
  if (/^\s*(?:only\s+)?(?:manually|manual|by hand|on demand|never|when i (?:run|ask for) it|only when i run it)\s*$/.test(s)) {
    return { ok: true, patch: { kind: "manual" } };
  }

  const read: Read = { days: new Set() };
  const take = (pattern: RegExp, use: (...groups: string[]) => void) => {
    s = s.replace(pattern, (...match) => {
      use(...(match.slice(1, -2) as string[]));
      return " ";
    });
  };

  // In N minutes, hours or days: one run, that long from now.
  take(new RegExp(`\\bin ${COUNT} ?(minutes?|mins?|hours?|hrs?|days?)\\b`, "g"), (count, unit) => {
    const n = countOf(count);
    if (n !== null) read.inMinutes = Math.round(n * unitMinutes(unit));
  });
  // Dates: 2026-11-28, Nov 28 (2026), 28 Nov, the 28th of November.
  take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (y, mo, d) => { read.date = { y: Number(y), mo: Number(mo), d: Number(d) }; });
  take(new RegExp(`\\b(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b`, "g"), (month, d, y) => {
    read.date = { y: y ? Number(y) : undefined, mo: MONTHS.indexOf(month.slice(0, 3)) + 1, d: Number(d) };
  });
  take(new RegExp(`\\b(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})\\.?(?:,? (\\d{4}))?\\b`, "g"), (d, month, y) => {
    read.date = { y: y ? Number(y) : undefined, mo: MONTHS.indexOf(month.slice(0, 3)) + 1, d: Number(d) };
  });

  // A minute past every hour: "at :15", "on the hour", "15 past the hour".
  take(/(?:\bat )?(?<!\d):(\d{2})\b/g, (m) => { read.minute = Number(m); });
  take(/\bon the hour\b/g, () => { read.minute = 0; });
  take(/\b(\d{1,2}) (?:minutes? )?past (?:the|each|every) hour\b/g, (m) => { read.minute = Number(m); });
  // Times: 8am, 8:30 pm, 08:00, 20:15, noon, midnight, "at 9".
  const setTime = (h: number, m: number) => {
    if (h > 23 || m > 59) read.badTime = true;
    else read.time = { h, m };
  };
  take(/\b(?:at )?(\d{1,2})(?::(\d{2}))? ?([ap]m)\b/g, (h, m, half) => {
    const hour = Number(h);
    if (hour < 1 || hour > 12) { read.badTime = true; return; }
    setTime((hour % 12) + (half === "pm" ? 12 : 0), Number(m ?? 0));
  });
  take(/\b(?:at )?(\d{1,2}):(\d{2})\b/g, (h, m) => setTime(Number(h), Number(m)));
  take(/\b(?:at )?(\d{1,2}) ?o'?clock\b/g, (h) => setTime(Number(h), 0));
  take(/\b(?:at )?(noon|midday|midnight)\b/g, (word) => setTime(word === "midnight" ? 0 : 12, 0));
  take(/\bat (\d{1,2})\b(?! ?(?:st|nd|rd|th|minutes?|mins?|hours?|hrs?|days?|weeks?)\b)/g, (h) => setTime(Number(h), 0));

  // Today, tonight, tomorrow, next Monday: one run.
  take(/\b(today|tonight|tomorrow)\b/g, (word) => { read.relDay = word === "tomorrow" ? 1 : 0; });
  take(new RegExp(`\\bnext (${DAY})\\b`, "g"), (word) => { read.nextDay = dayOf(word) ?? undefined; });

  // Monthly, on a day of the month.
  take(/\b(?:monthly|every month|each month|a month|of (?:every|each|the) month)\b/g, () => { read.monthly = true; });
  if (read.monthly) {
    take(/\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/g, (d) => { read.monthDay = Number(d); });
    take(/\b(?:on )?day (\d{1,2})\b/g, (d) => { read.monthDay = Number(d); });
    take(/\b(?:on )?(?:the )?first(?: day)?\b/g, () => { read.monthDay = 1; });
  }

  // Every N minutes, hours, days or weeks; hourly; every other day.
  take(/\bhalf[- ]hourly\b/g, () => { read.every = { count: 30, unit: 1 }; });
  take(/\bhourly\b/g, () => { read.every = { count: 1, unit: 60 }; });
  take(new RegExp(`\\bevery (other )?(?:${COUNT} ?)?(minutes?|mins?|min|m|hours?|hrs?|hr|h|days?|weeks?)\\b`, "g"), (other, count, unit) => {
    let n = countOf(count);
    if (n === null) return;
    if (other) n *= 2;
    const size = unitMinutes(unit);
    // "every day" and "every week" are days, not intervals.
    if (n === 1 && size === 1440) read.daily = true;
    else if (n === 1 && size === 10080) read.weekly = true;
    else read.every = { count: n, unit: size };
  });

  // Days of the week.
  take(/\b(?:daily|everyday|every day|each day|nightly|every (?:morning|evening|night))\b/g, () => { read.daily = true; });
  take(/\b(?:weekdays?|workdays?|work days|working days|business days)\b/g, () => { for (const d of [1, 2, 3, 4, 5]) read.days.add(d); });
  take(/\b(?:weekends?)\b/g, () => { read.days.add(0); read.days.add(6); });
  take(/\b(?:weekly|every week|each week|a week)\b/g, () => { read.weekly = true; });
  take(new RegExp(`\\b(${DAY}) ?(?:-|–|to|through|thru|until|till) ?(${DAY})\\b`, "g"), (from, to) => {
    const a = dayOf(from), b = dayOf(to);
    if (a === null || b === null) return;
    // Monday first, wrapping past Sunday (Fri to Mon is Fri, Sat, Sun, Mon).
    const order = [...WEEK_ORDER, ...WEEK_ORDER];
    const start = order.indexOf(a as (typeof WEEK_ORDER)[number]);
    for (let i = start; i < start + 7; i += 1) {
      read.days.add(order[i]);
      if (order[i] === b) break;
    }
  });
  take(new RegExp(`\\b(${DAY})\\b`, "g"), (word) => {
    const day = dayOf(word);
    if (day !== null) read.days.add(day);
  });

  // Everything must have been read: what is left may only be filler.
  const left = s.replace(/[,&+/]/g, " ").split(/\s+/).filter((word) => word && !FILLER.has(word));
  if (left.length > 0) return { ok: false, problem: "unknown" };
  if (read.badTime) return { ok: false, problem: "time" };

  const time = read.time ? `${pad(read.time.h)}:${pad(read.time.m)}` : context.time && /^\d{1,2}:\d{2}$/.test(context.time) ? context.time.padStart(5, "0") : "09:00";
  const days = read.daily ? [0, 1, 2, 3, 4, 5, 6] : [...read.days].sort((a, b) => a - b);
  const once = read.inMinutes !== undefined || read.date !== undefined || read.relDay !== undefined || read.nextDay !== undefined;
  const repeats = days.length > 0 || read.weekly || read.every !== undefined || read.monthly || read.minute !== undefined;

  if (once) {
    if (repeats || [read.inMinutes !== undefined, read.date !== undefined, read.relDay !== undefined, read.nextDay !== undefined].filter(Boolean).length > 1) {
      return { ok: false, problem: "unknown" };
    }
    const now = context.now ?? new Date();
    const today = zonedParts(now, context.timezone);
    const nowLocal = local(today.y, today.mo, today.d, `${pad(today.h)}:${pad(today.mi)}`);
    if (read.inMinutes !== undefined) {
      if (read.time) return { ok: false, problem: "unknown" };
      const at = zonedParts(new Date(now.getTime() + read.inMinutes * 60_000), context.timezone);
      return { ok: true, patch: { kind: "once", at: local(at.y, at.mo, at.d, `${pad(at.h)}:${pad(at.mi)}`) } };
    }
    let day: { y: number; mo: number; d: number };
    if (read.relDay !== undefined) day = addDays(today.y, today.mo, today.d, read.relDay);
    else if (read.nextDay !== undefined) {
      const weekday = new Date(Date.UTC(today.y, today.mo - 1, today.d)).getUTCDay();
      day = addDays(today.y, today.mo, today.d, ((read.nextDay - weekday + 6) % 7) + 1);
    } else {
      const date = read.date!;
      // A date without a year is this year's, or next year's once it has passed.
      let y = date.y ?? today.y;
      if (date.y === undefined && (!validDate(y, date.mo, date.d) || local(y, date.mo, date.d, time) <= nowLocal)) y += 1;
      if (!validDate(y, date.mo, date.d)) return { ok: false, problem: "date" };
      day = { y, mo: date.mo, d: date.d };
    }
    const at = local(day.y, day.mo, day.d, time);
    if (at <= nowLocal) return { ok: false, problem: "past" };
    return { ok: true, patch: { kind: "once", at } };
  }

  if (read.monthly) {
    if (days.length > 0 || read.every || read.weekly || read.minute !== undefined) return { ok: false, problem: "unknown" };
    const day = read.monthDay ?? 1;
    if (day < 1 || day > 31) return { ok: false, problem: "dayOfMonth" };
    const [h, m] = time.split(":").map(Number);
    return { ok: true, patch: { kind: "cron", expression: `${m} ${h} ${day} * *` } };
  }

  if (read.every || read.minute !== undefined) {
    if (read.weekly) return { ok: false, problem: "unknown" };
    const minutes = read.every ? Math.round(read.every.count * read.every.unit) : 60;
    if (read.time) return { ok: false, problem: "intervalTime" };
    if (read.minute !== undefined && read.minute > 59) return { ok: false, problem: "time" };
    if (!Number.isInteger(minutes) || minutes < INTERVAL_MIN || minutes > INTERVAL_MAX) return { ok: false, problem: "range" };
    const dow = days.length > 0 ? cronDays(days) : "*";
    // Some days only, or a minute past the hour: a cron expression, when the interval divides
    // the hour or the day evenly.
    if (dow !== "*" || read.minute !== undefined) {
      if (minutes < 60 && read.minute === undefined && 60 % minutes === 0) return { ok: true, patch: { kind: "cron", expression: `*/${minutes} * * * ${dow}` } };
      if (minutes % 60 === 0 && 24 % (minutes / 60) === 0) {
        const hours = minutes / 60;
        return { ok: true, patch: { kind: "cron", expression: `${read.minute ?? 0} ${hours === 1 ? "*" : `*/${hours}`} * * ${dow}` } };
      }
      return { ok: false, problem: "unknown" };
    }
    return { ok: true, patch: { kind: "interval", everyMinutes: String(minutes) } };
  }

  if (read.weekly && days.length === 0) return { ok: false, problem: "whichDay" };
  if (days.length > 0) return { ok: true, patch: { kind: "weekdays", days, ...(read.time ? { time } : {}) } };
  // A time alone: the days stay as they are (every day when none are chosen).
  if (read.time) return { ok: true, patch: { kind: "weekdays", time } };
  return { ok: false, problem: "unknown" };
}

/** The draft with a phrase's fields applied (a new interval or date starts afresh). */
export function applyPhrase(draft: ScheduleDraft, patch: SchedulePatch): ScheduleDraft {
  const next = { ...draft, ...patch };
  if (patch.kind === "weekdays" && next.days.length === 0) next.days = [0, 1, 2, 3, 4, 5, 6];
  return next;
}

// --- saying it back --------------------------------------------------------------------------
// In the words the routine cards use (lib/agent-automation.ts scheduleWords), so the editor and
// the card say a schedule the same way, plus the cron shapes a phrase writes (monthly, a minute
// past the hour, an interval on some days), which the card can only call "custom".

type T = (key: string, params?: Record<string, string | number>) => string;

const say = (words: Words, t: T) => t(words.key, words.params);
const UNREADABLE = "agentAutomation.schedule.unreadable";

/** "08:00" said in the reader's language ("8:00 AM" in English, "08:00" in German). */
export function clockText(time: string, locale: string): string {
  return clockTime(time, locale) ?? time;
}

function listText(items: readonly string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** Days of the week said briefly: "Mon–Fri", "Mon, Wed, and Fri" (Monday first). */
export function daysText(days: readonly number[], locale: string, t: T): string {
  const set = new Set(days);
  const ordered = WEEK_ORDER.filter((day) => set.has(day));
  const name = (day: number) => weekdayName(day, locale, "short");
  // One run of three or more days in a row (Monday first) reads as a range.
  const first = WEEK_ORDER.indexOf(ordered[0]);
  const together = ordered.length >= 3 && ordered.every((day, i) => WEEK_ORDER[first + i] === day);
  if (together) return t("schedule.range", { from: name(ordered[0]), to: name(ordered[ordered.length - 1]) });
  return listText(ordered.map(name), locale);
}

// The card's words for a routine of this kind and spec (no zone: the editor shows it beside).
function cardWords(kind: ScheduleKind, spec: Record<string, unknown>, locale: string): Words {
  return scheduleWords({ schedule_kind: kind, schedule_spec: spec, timezone: "UTC" }, locale, "UTC").words;
}

function parseCronDays(field: string): number[] | null {
  const out = new Set<number>();
  for (const part of field.split(",")) {
    const range = /^(\d)-(\d)$/.exec(part);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      if (a > b || b > 7) return null;
      for (let d = a; d <= b; d += 1) out.add(d % 7);
    } else if (/^\d$/.test(part) && Number(part) <= 7) out.add(Number(part) % 7);
    else return null;
  }
  return [...out];
}

// A cron expression of the shapes a phrase writes, said back; null for any other.
function cronText(expression: string, locale: string, t: T): string | null {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [minute, hour, dom, month, dow] = fields;
  if (month !== "*") return null;
  const days = dow === "*" ? null : parseCronDays(dow);
  if (dow !== "*" && days === null) return null;
  const at = /^\d{1,2}$/.test(minute) ? minute.padStart(2, "0") : null;
  const withDays = (text: string) => (days ? t("schedule.withDays", { schedule: text, days: daysText(days, locale, t) }) : text);
  // Monthly on a day: "0 9 1 * *".
  if (at && /^\d{1,2}$/.test(hour) && /^\d{1,2}$/.test(dom) && !days) {
    return t("schedule.monthly", { day: Number(dom), time: clockText(`${hour}:${at}`, locale) });
  }
  if (dom !== "*") return null;
  // Some days at a time: "0 9 * * 1-5", as the card says a days-of-the-week routine.
  if (at && /^\d{1,2}$/.test(hour) && days) return say(cardWords("weekdays", { days, time: `${hour.padStart(2, "0")}:${at}` }, locale), t);
  // Every N hours (N = 1: "*"), on the hour or at a minute past it.
  const everyHours = hour === "*" ? 1 : Number(/^\*\/(\d{1,2})$/.exec(hour)?.[1] ?? NaN);
  if (at && Number.isInteger(everyHours) && everyHours > 0) {
    const every = say(cardWords("interval", { every_minutes: everyHours * 60 }, locale), t);
    return withDays(at === "00" ? every : t("schedule.atMinute", { schedule: every, minute: at }));
  }
  // Every N minutes: "*/15 * * * 1-5".
  const everyMinutes = /^\*\/(\d{1,2})$/.exec(minute);
  if (everyMinutes && hour === "*") return withDays(say(cardWords("interval", { every_minutes: Number(everyMinutes[1]) }, locale), t));
  return null;
}

/**
 * A schedule draft said in the reader's language: "Mon-Fri at 8:00 AM", "Every 2 hours",
 * "Monthly on day 1 at 9:00 AM", "Once, on Nov 28, 2026, 10:00 AM". null while the draft is not
 * complete enough to say (no day chosen, no date).
 */
export function describeSchedule(draft: ScheduleDraft, locale: string, t: T): string | null {
  if (draft.kind === "once") {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(draft.at.trim());
    if (!match) return null;
    const [, y, mo, d, h, mi] = match.map(Number);
    // The wall-clock time in the routine's zone, said as it is (read as UTC so no zone moves it).
    let when: string;
    try {
      when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo - 1, d, h, mi)));
    } catch {
      when = draft.at;
    }
    return t("agentAutomation.schedule.once", { when });
  }
  if (draft.kind === "cron") {
    const expression = draft.expression.trim();
    if (!expression) return null;
    const text = cronText(expression, locale, t);
    if (text) return text;
  }
  const words = cardWords(draft.kind, scheduleSpec(draft), locale);
  return words.key === UNREADABLE ? null : say(words, t);
}
