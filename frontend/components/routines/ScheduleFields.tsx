"use client";

// The schedule part of the routine editor. First a plain-English field ("every weekday at 8am",
// lib/schedule-phrase.ts): what it reads goes straight into the draft, and the line under it says
// the schedule back in the reader's language with the next three runs the server worked out (POST
// /routines/preview), before anything is saved. The same line describes the schedule when nothing
// is typed. The fields to set it by hand (kind, days and time, interval, date, cron, time zone)
// stay under a disclosure; changing one clears the phrase, since it no longer says what runs.
// Save waits for the server's check: it uses the answer when there is one and otherwise asks the
// server itself (useSchedulePreview's check), then saves or says why not.
import { Calendar, CircleHelp, Clock } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { api, ApiError, type ScheduleKind } from "@/lib/api";
import { browserTimezone, schedulePreviewKey, type ScheduleDraft } from "@/lib/routines";
import {
  dayChipKey,
  previewFailure,
  SCHEDULE_KIND_ORDER,
  schedulePreviewable,
  shortMoment,
  splitPlaceholder,
  timeZoneChoices,
  timeZoneOptions,
  toggleDay,
  usesTimezone,
  weekdayName,
  WEEK_ORDER,
  zoneCity,
  type DraftField,
} from "@/lib/routines-page";
import { applyPhrase, describeSchedule, parseSchedulePhrase, type PhraseProblem } from "@/lib/schedule-phrase";
import type { Words } from "@/lib/agent-automation";
import { useT } from "@/lib/use-i18n";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { Disclosure, useLocale } from "./shared";

/** The server's answer for one schedule draft (its preview key). */
export type SchedulePreview =
  | { key: string; status: "valid"; dates: string[] }
  | { key: string; status: "invalid"; problem: string }
  | { key: string; status: "failed" };

export type SchedulePreviewState = {
  // The draft's preview key.
  key: string;
  // Complete enough to be checked (a day and a time, an interval in range, a date…).
  ready: boolean;
  // The answer for this draft; null while it is being checked (or before it is complete).
  current: SchedulePreview | null;
  // Ask the server about a draft now, sharing a request already on its way for the same draft.
  check: (key: string) => Promise<SchedulePreview>;
  // Ask again after the check got no answer.
  retry: () => void;
};

/**
 * The server's check of a schedule draft: asked 300 ms after the draft last changed, again on
 * Retry, and at once when Save needs an answer it does not have yet. A refusal (400, 422) means
 * the schedule is wrong; no answer (offline, a server error) only means it could not be checked,
 * and Retry or Save asks again. An answer for a draft that has changed since is not shown.
 */
export function useSchedulePreview(schedule: ScheduleDraft): SchedulePreviewState {
  const t = useT();
  const key = schedulePreviewKey(schedule);
  const ready = schedulePreviewable(schedule);
  const [result, setResult] = useState<SchedulePreview | null>(null);
  const latest = useRef(key);
  const inflight = useRef<{ key: string; promise: Promise<SchedulePreview> } | null>(null);
  useEffect(() => { latest.current = key; }, [key]);

  const check = useCallback((target: string): Promise<SchedulePreview> => {
    if (inflight.current?.key === target) return inflight.current.promise;
    const { kind, spec, timezone } = JSON.parse(target) as { kind: ScheduleKind; spec: Record<string, unknown>; timezone: string };
    const promise = api.previewSchedule(kind, spec, timezone).then(
      (answer): SchedulePreview => ({ key: target, status: "valid", dates: answer.next_dates }),
      (err: unknown): SchedulePreview => {
        if (previewFailure(err instanceof ApiError ? err.status : null) === "failed") return { key: target, status: "failed" };
        return { key: target, status: "invalid", problem: err instanceof ApiError && err.message ? err.message : t("routines.preview.invalid") };
      },
    );
    const entry = { key: target, promise };
    inflight.current = entry;
    void promise.then((answer) => {
      if (inflight.current === entry) inflight.current = null;
      if (answer.key === latest.current) setResult(answer);
    });
    return promise;
  }, [t]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { void check(key); }, 300);
    return () => clearTimeout(timer);
  }, [key, ready, check]);

  const retry = useCallback(() => {
    setResult(null);
    void check(latest.current);
  }, [check]);

  return { key, ready, current: ready && result?.key === key ? result : null, check, retry };
}

// The hint for a phrase the field could not read (lib/locales/redesign-p6-extra.ts).
const PROBLEM_KEYS: Record<PhraseProblem, string> = {
  unknown: "schedule.phrase.unknown",
  time: "schedule.phrase.time",
  range: "schedule.phrase.range",
  intervalTime: "schedule.phrase.intervalTime",
  dayOfMonth: "schedule.phrase.dayOfMonth",
  date: "schedule.phrase.date",
  past: "schedule.phrase.past",
  whichDay: "schedule.phrase.whichDay",
};

// How many of the server's next dates the line lists.
const NEXT_RUNS = 3;

export function ScheduleFields({
  value,
  onChange,
  preview,
  problems,
  initialPhrase,
}: {
  value: ScheduleDraft;
  onChange: (next: ScheduleDraft) => void;
  // The server's check of this draft (useSchedulePreview, held by the editor so Save can wait for it).
  preview: SchedulePreviewState;
  // Shown only once Save has been pressed.
  problems: Partial<Record<DraftField, Words>>;
  // A phrase to start from (a starter's schedulePhrase, lib/prefill.ts): read once, on mount.
  initialPhrase?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const phraseId = useId();
  const statusId = useId();
  const daysId = useId();
  const zonesId = useId();
  const [phrase, setPhrase] = useState(initialPhrase ?? "");
  const [byHand, setByHand] = useState(false);
  // Every zone the browser knows, read once (with UTC and the routine's own zone).
  const [zones] = useState(() => timeZoneChoices(value.timezone));
  // Each by its city ("Tijuana time"); the value stays the IANA name the server stores.
  const zoneOptions = useMemo(() => timeZoneOptions(zones, (city) => t("routines.zone.city", { city }), locale), [zones, t, locale]);
  // A browser that cannot list its zones offers only UTC and the routine's own: a typed name then.
  const zonePicker = zones.length > 2;
  const zoned = usesTimezone(value.kind);
  const shownZone = zoned ? value.timezone.trim() || "UTC" : browserTimezone();
  const { current, ready, retry } = preview;
  const kindOptions = useMemo(() => SCHEDULE_KIND_ORDER.map((kind) => ({ value: kind, label: t(`routines.kind.${kind}`) })), [t]);
  const weekdays = value.kind === "weekdays";

  // What the phrase reads as now, in the routine's zone (a one-time run is a time there).
  const read = (text: string, draft: ScheduleDraft) => parseSchedulePhrase(text, { timezone: draft.timezone.trim() || "UTC", time: draft.time });
  const result = phrase.trim() ? read(phrase, value) : null;

  const typePhrase = (text: string) => {
    setPhrase(text);
    const next = text.trim() ? read(text, value) : null;
    if (next?.ok) onChange(applyPhrase(value, next.patch));
  };
  // A field set by hand: the phrase no longer says what runs, so it goes.
  const set = (patch: Partial<ScheduleDraft>) => {
    setPhrase("");
    onChange({ ...value, ...patch });
  };
  // A new zone keeps the phrase: it is read again there ("in 2 hours" is another wall-clock time).
  const setZone = (timezone: string) => {
    const moved = { ...value, timezone };
    const again = phrase.trim() ? read(phrase, moved) : null;
    onChange(again?.ok ? applyPhrase(moved, again.patch) : moved);
  };

  // A starter's phrase is read once, as if typed.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !initialPhrase?.trim()) return;
    seeded.current = true;
    const next = read(initialPhrase, value);
    if (next?.ok) onChange(applyPhrase(value, next.patch));
    // Only on mount: later edits go through typePhrase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const described = describeSchedule(value, locale, t);
  const zoneName = zoned ? (zoneCity(shownZone) ? t("routines.zone.city", { city: zoneCity(shownZone)! }) : shownZone) : null;
  const dates = current?.status === "valid" ? current.dates.slice(0, NEXT_RUNS).map((iso) => shortMoment(iso, locale, shownZone)).filter(Boolean) : null;
  const manual = value.kind === "manual";

  const zoneField = (
    <Field label={t("routines.field.timezone")}>
      {(ids) => (zonePicker ? (
        <Select
          {...ids}
          value={value.timezone}
          options={zoneOptions}
          onChange={(event) => setZone(event.target.value)}
          className="h-control touch:h-touch"
        />
      ) : (
        <>
          <Input
            {...ids}
            list={zonesId}
            value={value.timezone}
            onChange={(event) => setZone(event.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <datalist id={zonesId}>
            {zones.map((zone) => <option key={zone} value={zone} />)}
          </datalist>
        </>
      ))}
    </Field>
  );

  // The children keep their places whichever kind is chosen, so the disclosure (and the kind
  // picker in it, which may have focus) is never mounted afresh when the kind changes.
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={phraseId} className="text-small font-medium text-ink">{t("schedule.phrase.label")}</label>
        <Input
          id={phraseId}
          value={phrase}
          onChange={(event) => typePhrase(event.target.value)}
          placeholder={t("schedule.phrase.placeholder")}
          aria-describedby={statusId}
          // The phrase is English whatever the page's language, so the browser checks it as English.
          lang="en"
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="done"
        />
        {/* What runs, said back, and when it runs next: read out as it changes. */}
        <div id={statusId} role="status" className="flex min-w-0 items-start gap-2 pt-0.5 text-xs">
          {result && !result.ok ? (
            <>
              <CircleHelp size={14} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0 text-faint" />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-ink">{t(PROBLEM_KEYS[result.problem])}</span>
                {described && <span className="text-muted">{t("schedule.phrase.kept", { schedule: described })}</span>}
              </span>
            </>
          ) : (
            <>
              <Clock size={14} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0 text-faint" />
              <span className="flex min-w-0 flex-col gap-0.5">
                {described ? (
                  <span className="font-medium text-ink [overflow-wrap:anywhere]">{zoneName ? `${described} · ${zoneName}` : described}</span>
                ) : null}
                {manual ? null : !ready ? (
                  <span className="text-muted">{t("routines.preview.incomplete")}</span>
                ) : current === null ? (
                  <span className="text-muted">{t("routines.preview.checking")}</span>
                ) : dates !== null ? (
                  <span className="text-muted">{dates.length > 0 ? <NextRuns dates={dates} /> : t("routines.preview.none")}</span>
                ) : null}
              </span>
            </>
          )}
        </div>
        {current?.status === "invalid" && (
          <p role="alert" className="mt-1 flex items-start gap-2 rounded-field bg-danger-bg px-3 py-2.5 text-label font-medium text-danger-on">
            <Calendar size={15} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{current.problem}</span>
          </p>
        )}
        {current?.status === "failed" && <CheckFailed onRetry={retry} />}
      </div>

      {/* Open while a field in it has a problem to fix (after Save). */}
      <Disclosure title={t("schedule.byHand")} open={byHand || Boolean(problems.days || problems.everyMinutes)} onOpenChange={setByHand}>
        <Field label={t("routines.field.runs")}>
          {(ids) => (
            <Select
              {...ids}
              value={value.kind}
              options={kindOptions}
              onChange={(event) => set({ kind: event.target.value as ScheduleKind })}
              className="h-control touch:h-touch"
            />
          )}
        </Field>

        {weekdays && (
          <>
            <div className="flex flex-col gap-1.5">
              <span id={daysId} className="text-small font-medium text-ink">{t("routines.field.days")}</span>
              <div role="group" aria-labelledby={daysId} className="flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((day) => {
                  const on = value.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      aria-label={weekdayName(day, locale, "long")}
                      onClick={() => set({ days: toggleDay(value.days, day) })}
                      className={cn(
                        "inline-flex size-9 cursor-pointer items-center justify-center rounded-field border text-small font-medium transition-colors duration-(--dur-fast) touch:size-11",
                        on ? "border-accent bg-accent-bg text-accent-text" : "border-line-field bg-raised text-muted hover:bg-hover hover:text-ink",
                      )}
                    >
                      {t(dayChipKey(day))}
                    </button>
                  );
                })}
              </div>
              {problems.days && <p role="alert" className="text-xs text-danger">{t(problems.days.key, problems.days.params)}</p>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("routines.field.time")}>
                {(ids) => <Input {...ids} type="time" value={value.time} onChange={(event) => set({ time: event.target.value })} required />}
              </Field>
              {zoneField}
            </div>
          </>
        )}

        {value.kind === "interval" && (
          <Field
            label={t("routines.field.every")}
            hint={t("routines.field.everyHint")}
            error={problems.everyMinutes ? t(problems.everyMinutes.key, problems.everyMinutes.params) : undefined}
          >
            {(ids) => (
              <Input
                {...ids}
                type="number"
                inputMode="numeric"
                min={5}
                max={10080}
                value={value.everyMinutes}
                onChange={(event) => set({ everyMinutes: event.target.value })}
                className="sm:max-w-40"
              />
            )}
          </Field>
        )}

        {value.kind === "once" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("routines.field.at")}>
              {(ids) => <Input {...ids} type="datetime-local" value={value.at} onChange={(event) => set({ at: event.target.value })} required />}
            </Field>
            {zoneField}
          </div>
        )}

        {value.kind === "cron" && (
          <>
            <Field label={t("routines.field.cron")} hint={t("routines.field.cronHint")}>
              {(ids) => (
                <Input
                  {...ids}
                  value={value.expression}
                  onChange={(event) => set({ expression: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono"
                />
              )}
            </Field>
            {zoneField}
          </>
        )}

        {manual && <p className="text-small text-muted">{t("routines.field.manualHint")}</p>}
      </Disclosure>
    </div>
  );
}

// "Next: Fri Nov 20, 8:00 AM · Mon Nov 23, 8:00 AM": the line wraps between dates, never inside one.
function NextRuns({ dates }: { dates: string[] }) {
  const t = useT();
  const around = splitPlaceholder(t("routines.next.dates"), "dates");
  if (!around) return <>{t("routines.next.dates", { dates: dates.join(" · ") })}</>;
  return (
    <>
      {around[0]}
      {dates.map((date, index) => (
        <span key={index}>
          {index > 0 && " · "}
          <span className="whitespace-nowrap">{date}</span>
        </span>
      ))}
      {around[1]}
    </>
  );
}

// The check got no answer: not a verdict on the schedule, so no status colour, and a way to ask again.
function CheckFailed({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div role="status" className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-field bg-inset px-3 py-2.5 text-label text-muted">
      <span className="flex min-w-0 flex-[1_1_12rem] items-start gap-2">
        <Calendar size={15} strokeWidth={1.7} aria-hidden="true" className="mt-px shrink-0" />
        <span className="min-w-0">{t("routines.preview.failed")}</span>
      </span>
      <Button onClick={onRetry}>{t("routines.preview.retry")}</Button>
    </div>
  );
}
