import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPhrase, clockText, daysText, describeSchedule, INTERVAL_MAX, INTERVAL_MIN, parseSchedulePhrase } from "./schedule-phrase.ts";
import { emptySchedule } from "./routines.ts";

// 10:00 on Friday 20 November 2026 in Tijuana (UTC-8); 18:00 UTC.
const NOW = new Date("2026-11-20T18:00:00Z");
const TIJUANA = { timezone: "America/Tijuana", time: "09:00", now: NOW };
const read = (phrase, context = TIJUANA) => parseSchedulePhrase(phrase, context);
const patch = (phrase, context) => {
  const result = read(phrase, context);
  assert.equal(result?.ok, true, `${phrase} should read, got ${JSON.stringify(result)}`);
  return result.patch;
};
const problem = (phrase, context) => {
  const result = read(phrase, context);
  assert.equal(result?.ok, false, `${phrase} should not read, got ${JSON.stringify(result)}`);
  return result.problem;
};

test("an empty phrase reads as nothing", () => {
  assert.equal(read(""), null);
  assert.equal(read("   "), null);
});

test("days of the week, with or without a time", () => {
  assert.deepEqual(patch("every weekday at 8am"), { kind: "weekdays", days: [1, 2, 3, 4, 5], time: "08:00" });
  assert.deepEqual(patch("Every weekday at 8 a.m."), { kind: "weekdays", days: [1, 2, 3, 4, 5], time: "08:00" });
  assert.deepEqual(patch("weekdays 8:30"), { kind: "weekdays", days: [1, 2, 3, 4, 5], time: "08:30" });
  assert.deepEqual(patch("mon-fri at 17:45"), { kind: "weekdays", days: [1, 2, 3, 4, 5], time: "17:45" });
  assert.deepEqual(patch("Monday through Wednesday at 6:05 pm"), { kind: "weekdays", days: [1, 2, 3], time: "18:05" });
  assert.deepEqual(patch("every monday and thursday at 9"), { kind: "weekdays", days: [1, 4], time: "09:00" });
  assert.deepEqual(patch("every mon, wed & fri at 10:15"), { kind: "weekdays", days: [1, 3, 5], time: "10:15" });
  assert.deepEqual(patch("Tuesdays and Thursdays at noon"), { kind: "weekdays", days: [2, 4], time: "12:00" });
  assert.deepEqual(patch("weekends at noon"), { kind: "weekdays", days: [0, 6], time: "12:00" });
  assert.deepEqual(patch("daily at 7pm"), { kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6], time: "19:00" });
  assert.deepEqual(patch("every morning at 7"), { kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6], time: "07:00" });
  assert.deepEqual(patch("at 9 o'clock every tuesday"), { kind: "weekdays", days: [2], time: "09:00" });
  assert.deepEqual(patch("every day at midnight"), { kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6], time: "00:00" });
  // A range wraps past Sunday.
  assert.deepEqual(patch("friday to monday at 6pm"), { kind: "weekdays", days: [0, 1, 5, 6], time: "18:00" });
  // No time: the draft keeps its own.
  assert.deepEqual(patch("every day"), { kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6] });
  assert.deepEqual(patch("weekly on monday"), { kind: "weekdays", days: [1] });
  // A time alone keeps the days (applyPhrase fills in every day when none are chosen).
  assert.deepEqual(patch("9am"), { kind: "weekdays", time: "09:00" });
});

test("every few minutes, hours or days, within the server's 5 minutes to 7 days", () => {
  assert.deepEqual(patch("every 2 hours"), { kind: "interval", everyMinutes: "120" });
  assert.deepEqual(patch("every 15 minutes"), { kind: "interval", everyMinutes: "15" });
  assert.deepEqual(patch("every 5 mins"), { kind: "interval", everyMinutes: "5" });
  assert.deepEqual(patch("every half hour"), { kind: "interval", everyMinutes: "30" });
  assert.deepEqual(patch("every quarter hour"), { kind: "interval", everyMinutes: "15" });
  assert.deepEqual(patch("every three hours"), { kind: "interval", everyMinutes: "180" });
  assert.deepEqual(patch("hourly"), { kind: "interval", everyMinutes: "60" });
  assert.deepEqual(patch("every hour"), { kind: "interval", everyMinutes: "60" });
  assert.deepEqual(patch("every other day"), { kind: "interval", everyMinutes: "2880" });
  assert.deepEqual(patch("every 7 days"), { kind: "interval", everyMinutes: String(INTERVAL_MAX) });
  assert.equal(INTERVAL_MIN, 5);
  assert.equal(problem("every 3 minutes"), "range");
  assert.equal(problem("every minute"), "range");
  assert.equal(problem("every 2 weeks"), "range");
  assert.equal(problem("every 8 days"), "range");
  // An interval has no time of day.
  assert.equal(problem("every 2 hours at 9am"), "intervalTime");
});

test("an interval on some days, or at a minute past the hour, becomes a cron expression", () => {
  assert.deepEqual(patch("every 15 minutes on weekdays"), { kind: "cron", expression: "*/15 * * * 1-5" });
  assert.deepEqual(patch("every 2 hours on weekdays"), { kind: "cron", expression: "0 */2 * * 1-5" });
  assert.deepEqual(patch("hourly on mon, wed and fri"), { kind: "cron", expression: "0 * * * 1,3,5" });
  assert.deepEqual(patch("hourly at :15"), { kind: "cron", expression: "15 * * * *" });
  assert.deepEqual(patch("every hour at :30"), { kind: "cron", expression: "30 * * * *" });
  assert.deepEqual(patch("every hour on the hour"), { kind: "cron", expression: "0 * * * *" });
  assert.deepEqual(patch("20 past the hour"), { kind: "cron", expression: "20 * * * *" });
  // Not evenly: not a schedule cron can say.
  assert.equal(problem("every 7 minutes on weekdays"), "unknown");
  assert.equal(problem("every 5 hours on weekdays"), "unknown");
});

test("monthly on a day of the month", () => {
  assert.deepEqual(patch("monthly on the 1st at 9am"), { kind: "cron", expression: "0 9 1 * *" });
  assert.deepEqual(patch("on the 15th of every month at 14:30"), { kind: "cron", expression: "30 14 15 * *" });
  assert.deepEqual(patch("every month on day 3"), { kind: "cron", expression: "0 9 3 * *" });
  // No day: the first; no time: the draft's.
  assert.deepEqual(patch("monthly", { ...TIJUANA, time: "07:35" }), { kind: "cron", expression: "35 7 1 * *" });
  assert.equal(problem("monthly on the 32nd"), "dayOfMonth");
});

test("once: today, tomorrow, a date or a while from now, in the routine's time zone", () => {
  assert.deepEqual(patch("tomorrow at 3pm"), { kind: "once", at: "2026-11-21T15:00" });
  assert.deepEqual(patch("today at 3pm"), { kind: "once", at: "2026-11-20T15:00" });
  assert.deepEqual(patch("nov 28 at 10am"), { kind: "once", at: "2026-11-28T10:00" });
  assert.deepEqual(patch("28 November 2026 10:00"), { kind: "once", at: "2026-11-28T10:00" });
  assert.deepEqual(patch("the 2nd of december at 8:15am"), { kind: "once", at: "2026-12-02T08:15" });
  assert.deepEqual(patch("2026-12-01 09:30"), { kind: "once", at: "2026-12-01T09:30" });
  assert.deepEqual(patch("next monday at 9am"), { kind: "once", at: "2026-11-23T09:00" });
  // Next Friday on a Friday is a week away.
  assert.deepEqual(patch("next friday at 9am"), { kind: "once", at: "2026-11-27T09:00" });
  assert.deepEqual(patch("in 30 minutes"), { kind: "once", at: "2026-11-20T10:30" });
  assert.deepEqual(patch("in 2 hours"), { kind: "once", at: "2026-11-20T12:00" });
  // No time: the draft's.
  assert.deepEqual(patch("tomorrow"), { kind: "once", at: "2026-11-21T09:00" });
  // A date without a year that has passed is next year's.
  assert.deepEqual(patch("jan 5 at 9am"), { kind: "once", at: "2027-01-05T09:00" });
  assert.deepEqual(patch("nov 20 at 9am"), { kind: "once", at: "2027-11-20T09:00" });
  // The same moment is another day elsewhere: 18:00 UTC on the 20th is the 21st in Tokyo.
  assert.deepEqual(patch("today at 11pm", { ...TIJUANA, timezone: "Asia/Tokyo" }), { kind: "once", at: "2026-11-21T23:00" });
  assert.equal(problem("today at 8am"), "past");
  assert.equal(problem("2026-11-01 at 9am"), "past");
  assert.equal(problem("feb 30 at 9am"), "date");
  assert.equal(problem("tomorrow every monday"), "unknown");
});

test("by hand, cron, and what cannot be read", () => {
  assert.deepEqual(patch("manually"), { kind: "manual" });
  assert.deepEqual(patch("only by hand"), { kind: "manual" });
  assert.deepEqual(patch("0  9 * * 1-5"), { kind: "cron", expression: "0 9 * * 1-5" });
  // A leftover word means the whole phrase is not read, never half of it.
  assert.equal(problem("every weekday except holidays"), "unknown");
  assert.equal(problem("whenever it rains"), "unknown");
  assert.equal(problem("weekly"), "whichDay");
  assert.equal(problem("at 25:00"), "time");
  assert.equal(problem("13pm"), "time");
  assert.equal(problem("every hour at :75"), "time");
});

test("a phrase's fields go on the draft; a time alone with no days runs every day", () => {
  const draft = { ...emptySchedule("America/Tijuana"), days: [] };
  assert.deepEqual(applyPhrase(draft, { kind: "weekdays", time: "07:00" }).days, [0, 1, 2, 3, 4, 5, 6]);
  const interval = applyPhrase(emptySchedule("UTC"), { kind: "interval", everyMinutes: "120" });
  assert.equal(interval.kind, "interval");
  assert.equal(interval.everyMinutes, "120");
  assert.equal(interval.timezone, "UTC");
});

// A stand-in for t(): the key and its params, so the tests read what is said, not a translation.
const t = (key, params) => (params ? `${key}${JSON.stringify(params)}` : key);
const said = (draft, locale = "en") => describeSchedule({ ...emptySchedule("UTC"), ...draft }, locale, t);

test("times and days are said in the reader's language", () => {
  assert.equal(clockText("08:00", "en-US"), "8:00 AM");
  assert.equal(clockText("17:45", "de"), "17:45");
  assert.equal(clockText("nonsense", "en"), "nonsense");
  assert.equal(daysText([1, 2, 3, 4, 5], "en", t), 'schedule.range{"from":"Mon","to":"Fri"}');
  assert.equal(daysText([5, 1, 3], "en", t), "Mon, Wed, and Fri");
  assert.equal(daysText([6, 0], "en", t), "Sat and Sun");
  // German keeps its own names and "und" (the exact short names follow the ICU in use).
  assert.match(daysText([1, 2], "de", t), /^Mo.* und Di/);
});

test("days, intervals and by-hand drafts are said as the routine cards say them", () => {
  assert.equal(said({ time: "08:00" }), 'agentAutomation.schedule.weekdays{"time":"8:00 AM"}');
  assert.equal(said({ days: [0, 1, 2, 3, 4, 5, 6] }), 'agentAutomation.schedule.daily{"time":"9:00 AM"}');
  assert.equal(said({ days: [0, 6] }), 'agentAutomation.schedule.weekends{"time":"9:00 AM"}');
  assert.equal(said({ kind: "interval", everyMinutes: "60" }), 'agentAutomation.schedule.every.hours.single{"n":1}');
  assert.equal(said({ kind: "interval", everyMinutes: "2880" }), 'agentAutomation.schedule.every.days.other{"n":2}');
  assert.equal(said({ kind: "manual" }), "agentAutomation.schedule.manual");
  // Not complete enough to say.
  assert.equal(said({ days: [] }), null);
  assert.equal(said({ kind: "interval", everyMinutes: "abc" }), null);
  assert.equal(said({ kind: "cron", expression: " " }), null);
  assert.equal(said({ kind: "once", at: "" }), null);
});

test("a one-time run is said at its wall-clock time, whatever the reader's zone", () => {
  assert.equal(said({ kind: "once", at: "2026-11-28T10:00" }), 'agentAutomation.schedule.once{"when":"Nov 28, 2026, 10:00 AM"}');
});

test("the cron shapes a phrase writes are said in words; any other stays custom", () => {
  assert.equal(said({ kind: "cron", expression: "0 9 1 * *" }), 'schedule.monthly{"day":1,"time":"9:00 AM"}');
  assert.equal(said({ kind: "cron", expression: "0 9 * * 1-5" }), 'agentAutomation.schedule.weekdays{"time":"9:00 AM"}');
  assert.equal(said({ kind: "cron", expression: "15 * * * *" }), 'schedule.atMinute{"schedule":"agentAutomation.schedule.every.hours.single{\\"n\\":1}","minute":"15"}');
  assert.equal(said({ kind: "cron", expression: "0 * * * *" }), 'agentAutomation.schedule.every.hours.single{"n":1}');
  assert.equal(said({ kind: "cron", expression: "*/15 * * * 1-5" }), 'schedule.withDays{"schedule":"agentAutomation.schedule.every.minutes.other{\\"n\\":15}","days":"schedule.range{\\"from\\":\\"Mon\\",\\"to\\":\\"Fri\\"}"}');
  assert.equal(said({ kind: "cron", expression: "0 */2 * * 1,3,5" }), 'schedule.withDays{"schedule":"agentAutomation.schedule.every.hours.other{\\"n\\":2}","days":"Mon, Wed, and Fri"}');
  assert.equal(said({ kind: "cron", expression: "5 4 * 6 *" }), 'agentAutomation.schedule.cron{"expression":"5 4 * 6 *"}');
  assert.equal(said({ kind: "cron", expression: "0 9 * * MON" }), 'agentAutomation.schedule.cron{"expression":"0 9 * * MON"}');
});

test("what a phrase reads is said back the same way", () => {
  const draft = { ...emptySchedule("America/Tijuana"), days: [] };
  const back = (phrase) => describeSchedule(applyPhrase(draft, patch(phrase)), "en", t);
  assert.equal(back("every weekday at 8am"), 'agentAutomation.schedule.weekdays{"time":"8:00 AM"}');
  assert.equal(back("monthly on the 1st at 9am"), 'schedule.monthly{"day":1,"time":"9:00 AM"}');
  assert.equal(back("every 2 hours"), 'agentAutomation.schedule.every.hours.other{"n":2}');
  assert.equal(back("tomorrow at 3pm"), 'agentAutomation.schedule.once{"when":"Nov 21, 2026, 3:00 PM"}');
});

test("every phrase the editor's examples show reads", () => {
  for (const phrase of ["every weekday at 8am", "every 2 hours", "tomorrow at 3pm", "monthly on the 1st at 9am"]) {
    assert.equal(read(phrase)?.ok, true, phrase);
  }
});
