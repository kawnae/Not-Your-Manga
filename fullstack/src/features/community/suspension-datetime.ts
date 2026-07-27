import { formatDistanceToNow } from "date-fns";

export const MAX_SUSPENSION_MS = 365 * 24 * 60 * 60 * 1000;

export const SUSPENSION_DURATION_PRESETS = [
  { id: "15m", label: "15 minutes", durationMs: 15 * 60 * 1000 },
  { id: "1h", label: "1 hour", durationMs: 60 * 60 * 1000 },
  { id: "24h", label: "24 hours", durationMs: 24 * 60 * 60 * 1000 },
  { id: "7d", label: "7 days", durationMs: 7 * 24 * 60 * 60 * 1000 },
  { id: "30d", label: "30 days", durationMs: 30 * 24 * 60 * 60 * 1000 },
  { id: "custom", label: "Custom", durationMs: null },
] as const;

export type SuspensionDurationPresetId =
  (typeof SUSPENSION_DURATION_PRESETS)[number]["id"];

export const DEFAULT_SUSPENSION_PRESET: SuspensionDurationPresetId = "15m";

export const SUSPENSION_ERROR = {
  missing: "Choose a future suspension time.",
  past: "Choose a future suspension time.",
  invalid: "The suspension time is invalid.",
  tooLong: "The suspension period is too long.",
} as const;

const ISO_TIMESTAMP_PATTERN = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function getBrowserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function utcIsoToLocalDateTimeValue(
  iso: string,
  referenceDate = new Date(iso),
): string {
  if (Number.isNaN(referenceDate.getTime())) return "";

  return [
    `${referenceDate.getFullYear()}-${pad2(referenceDate.getMonth() + 1)}-${pad2(referenceDate.getDate())}`,
    `${pad2(referenceDate.getHours())}:${pad2(referenceDate.getMinutes())}`,
  ].join("T");
}

export function localDateTimeValueToUtcIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toISOString();
}

export function addDurationToLocalDateTime(
  durationMs: number,
  now: Date = new Date(),
): string {
  return utcIsoToLocalDateTimeValue(
    new Date(now.getTime() + durationMs).toISOString(),
  );
}

export function localDateTimeFromPreset(
  presetId: SuspensionDurationPresetId,
  now: Date = new Date(),
): string {
  const preset = SUSPENSION_DURATION_PRESETS.find(
    (item) => item.id === presetId,
  );
  if (!preset || preset.durationMs == null) {
    return addDurationToLocalDateTime(
      SUSPENSION_DURATION_PRESETS.find(
        (item) => item.id === DEFAULT_SUSPENSION_PRESET,
      )!.durationMs!,
      now,
    );
  }

  return addDurationToLocalDateTime(preset.durationMs, now);
}

export function validateSuspensionUtcIso(
  utcIso: string | null | undefined,
  now: Date = new Date(),
): { ok: true; utcIso: string } | { ok: false; message: string } {
  if (!utcIso) {
    return { ok: false, message: SUSPENSION_ERROR.missing };
  }

  const untilMs = new Date(utcIso).getTime();
  if (Number.isNaN(untilMs)) {
    return { ok: false, message: SUSPENSION_ERROR.invalid };
  }

  if (untilMs <= now.getTime()) {
    return { ok: false, message: SUSPENSION_ERROR.past };
  }

  if (untilMs - now.getTime() > MAX_SUSPENSION_MS) {
    return { ok: false, message: SUSPENSION_ERROR.tooLong };
  }

  return { ok: true, utcIso };
}

export function validateSuspensionLocalDateTime(
  localValue: string,
  now: Date = new Date(),
): { ok: true; utcIso: string } | { ok: false; message: string } {
  if (!localValue.trim()) {
    return { ok: false, message: SUSPENSION_ERROR.missing };
  }

  const utcIso = localDateTimeValueToUtcIso(localValue);
  if (!utcIso) {
    return { ok: false, message: SUSPENSION_ERROR.invalid };
  }

  return validateSuspensionUtcIso(utcIso, now);
}

export function formatSuspensionDateTime(
  iso: string,
  timeZone: string = getBrowserTimeZone(),
): { time: string; date: string; timeZone: string } {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(date);
  const day = new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);

  return { time, date: day, timeZone };
}

export function formatSuspensionConfirmation(
  iso: string,
  timeZone: string = getBrowserTimeZone(),
): string {
  const { time, date } = formatSuspensionDateTime(iso, timeZone);
  return `User will be suspended until ${time} on ${date}.`;
}

export function formatSuspensionListLabel(
  iso: string,
  timeZone: string = getBrowserTimeZone(),
): string {
  const { time, date } = formatSuspensionDateTime(iso, timeZone);
  return `Suspended until ${time}, ${date}`;
}

export function formatSuspensionRelative(
  iso: string,
  now: Date = new Date(),
): string | null {
  const until = new Date(iso);
  if (Number.isNaN(until.getTime()) || until.getTime() <= now.getTime()) {
    return null;
  }

  return formatDistanceToNow(until, { addSuffix: true });
}

export function formatSuspensionTimezoneLabel(
  timeZone: string = getBrowserTimeZone(),
): string {
  return `Times shown in ${timeZone}`;
}

export function containsRawIsoTimestamp(value: string): boolean {
  return ISO_TIMESTAMP_PATTERN.test(value);
}

export function createDefaultSuspensionState(now: Date = new Date()) {
  return {
    preset: DEFAULT_SUSPENSION_PRESET,
    localValue: localDateTimeFromPreset(DEFAULT_SUSPENSION_PRESET, now),
  };
}
