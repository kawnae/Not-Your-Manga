import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import { adminSetUserModerationInputSchema } from "./moderation.schemas.ts";
import {
  addDurationToLocalDateTime,
  containsRawIsoTimestamp,
  DEFAULT_SUSPENSION_PRESET,
  formatSuspensionConfirmation,
  formatSuspensionListLabel,
  formatSuspensionRelative,
  formatSuspensionTimezoneLabel,
  localDateTimeFromPreset,
  localDateTimeValueToUtcIso,
  MAX_SUSPENSION_MS,
  SUSPENSION_DURATION_PRESETS,
  SUSPENSION_ERROR,
  utcIsoToLocalDateTimeValue,
  validateSuspensionLocalDateTime,
  validateSuspensionUtcIso,
} from "./suspension-datetime.ts";

const fixtureNow = new Date("2026-07-27T10:00:00.000Z");
const targetUserId = "00000000-0000-0000-0000-000000000001";

describe("suspension duration presets", () => {
  it("defaults to the 15-minute production workflow preset", () => {
    assert.equal(DEFAULT_SUSPENSION_PRESET, "15m");
  });

  it("calculates the 15-minute preset from the current time", () => {
    const local = localDateTimeFromPreset("15m", fixtureNow);
    const utcIso = localDateTimeValueToUtcIso(local);
    assert.ok(utcIso);
    assert.equal(
      new Date(utcIso!).getTime() - fixtureNow.getTime(),
      15 * 60 * 1000,
    );
  });

  for (const preset of SUSPENSION_DURATION_PRESETS) {
    if (preset.durationMs == null) continue;

    it(`calculates the ${preset.label} preset`, () => {
      const local = localDateTimeFromPreset(preset.id, fixtureNow);
      const utcIso = localDateTimeValueToUtcIso(local);
      assert.ok(utcIso);
      assert.equal(
        new Date(utcIso!).getTime() - fixtureNow.getTime(),
        preset.durationMs,
      );
    });
  }

  it("keeps a custom local value when the custom preset is selected", () => {
    const custom = "2026-08-03T21:30";
    assert.equal(
      localDateTimeFromPreset("custom", fixtureNow) !== custom,
      true,
    );
    const validation = validateSuspensionLocalDateTime(custom, fixtureNow);
    assert.equal(validation.ok, true);
  });
});

describe("suspension local and UTC conversion", () => {
  it("converts a local datetime-local value to UTC ISO", () => {
    const local = addDurationToLocalDateTime(60 * 60 * 1000, fixtureNow);
    const utcIso = localDateTimeValueToUtcIso(local);
    assert.ok(utcIso);
    assert.match(utcIso!, /Z$/);
  });

  it("converts UTC ISO back to a local datetime-local value", () => {
    const utcIso = "2026-08-03T11:28:19.642Z";
    const original = new Date(utcIso);
    const local = utcIsoToLocalDateTimeValue(utcIso);
    const roundTrip = localDateTimeValueToUtcIso(local);
    assert.ok(roundTrip);
    const expected = new Date(
      original.getFullYear(),
      original.getMonth(),
      original.getDate(),
      original.getHours(),
      original.getMinutes(),
    );
    assert.equal(new Date(roundTrip!).getTime(), expected.getTime());
  });

  it("round-trips across a DST boundary in the local environment", () => {
    const springForward = new Date("2026-03-08T06:30:00.000Z");
    const local = addDurationToLocalDateTime(2 * 60 * 60 * 1000, springForward);
    const utcIso = localDateTimeValueToUtcIso(local);
    assert.ok(utcIso);
    assert.equal(utcIsoToLocalDateTimeValue(utcIso!), local);
  });

  it("formats confirmation in a named timezone without raw ISO", () => {
    const confirmation = formatSuspensionConfirmation(
      "2026-07-27T11:45:00.000Z",
      "Australia/Melbourne",
    );
    assert.match(confirmation, /User will be suspended until/i);
    assert.match(confirmation, /July 27, 2026/);
    assert.equal(containsRawIsoTimestamp(confirmation), false);
  });
});

describe("suspension validation", () => {
  it("rejects a past local time", () => {
    const pastLocal = utcIsoToLocalDateTimeValue(
      new Date(fixtureNow.getTime() - 60_000).toISOString(),
    );
    const result = validateSuspensionLocalDateTime(pastLocal, fixtureNow);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, SUSPENSION_ERROR.past);
    }
  });

  it("rejects a missing local time", () => {
    const result = validateSuspensionLocalDateTime("", fixtureNow);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, SUSPENSION_ERROR.missing);
    }
  });

  it("rejects an invalid local time", () => {
    const result = validateSuspensionLocalDateTime("not-a-date", fixtureNow);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, SUSPENSION_ERROR.invalid);
    }
  });

  it("rejects an excessive duration", () => {
    const tooFar = new Date(
      fixtureNow.getTime() + MAX_SUSPENSION_MS + 60_000,
    ).toISOString();
    const result = validateSuspensionUtcIso(tooFar, fixtureNow);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, SUSPENSION_ERROR.tooLong);
    }
  });
});

describe("suspension display helpers", () => {
  it("formats a human-readable confirmation", () => {
    const confirmation = formatSuspensionConfirmation(
      "2026-07-27T11:45:00.000Z",
      "UTC",
    );
    assert.match(confirmation, /11:45/);
    assert.match(confirmation, /July 27, 2026/);
    assert.equal(containsRawIsoTimestamp(confirmation), false);
  });

  it("formats a list label and relative time", () => {
    const now = new Date();
    const iso = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    const label = formatSuspensionListLabel(iso, "UTC");
    assert.match(label, /Suspended until/i);
    assert.equal(containsRawIsoTimestamp(label), false);

    const relative = formatSuspensionRelative(iso, now);
    assert.match(relative ?? "", /15 minutes/i);
  });

  it("shows the detected timezone label", () => {
    const label = formatSuspensionTimezoneLabel("Australia/Melbourne");
    assert.equal(label, "Times shown in Australia/Melbourne");
  });
});

describe("admin suspension moderation schema", () => {
  it("accepts a future UTC ISO suspension time from a local conversion", () => {
    const now = new Date();
    const local = localDateTimeFromPreset("15m", now);
    const utcIso = localDateTimeValueToUtcIso(local);
    assert.ok(utcIso);

    const parsed = adminSetUserModerationInputSchema.parse({
      targetUserId,
      action: "suspend",
      internalNote: "temporary mute",
      suspendedUntil: utcIso,
    });

    assert.equal(parsed.suspendedUntil, utcIso);
    assert.match(parsed.suspendedUntil ?? "", /Z$/);
  });

  it("rejects a past suspension time with a safe error", () => {
    assert.throws(
      () =>
        adminSetUserModerationInputSchema.parse({
          targetUserId,
          action: "suspend",
          internalNote: "temporary mute",
          suspendedUntil: new Date(fixtureNow.getTime() - 60_000).toISOString(),
        }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        return /Choose a future suspension time/.test(error.message);
      },
    );
  });

  it("rejects an excessive suspension duration", () => {
    assert.throws(
      () =>
        adminSetUserModerationInputSchema.parse({
          targetUserId,
          action: "suspend",
          internalNote: "temporary mute",
          suspendedUntil: new Date(
            Date.now() + MAX_SUSPENSION_MS + 60_000,
          ).toISOString(),
        }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        return /too long/i.test(error.message);
      },
    );
  });
});

describe("admin users suspension UI", () => {
  const adminUsersPagePath = join(
    dirname(fileURLToPath(import.meta.url)),
    "../../components/admin/AdminUsersPage.tsx",
  );
  const suspensionFieldPath = join(
    dirname(fileURLToPath(import.meta.url)),
    "../../components/admin/SuspensionUntilField.tsx",
  );

  it("does not expose raw ISO input copy in the admin UI", () => {
    const adminUsersSource = readFileSync(adminUsersPagePath, "utf8");
    const suspensionFieldSource = readFileSync(suspensionFieldPath, "utf8");

    assert.equal(adminUsersSource.includes("Suspended until (ISO)"), false);
    assert.equal(suspensionFieldSource.includes("datetime-local"), true);
    assert.equal(suspensionFieldSource.includes("Suspended until"), true);
  });
});

describe("admin moderation protections", () => {
  it("keeps requireAdminMiddleware on moderation server functions", () => {
    const moderationFunctionsPath = join(
      dirname(fileURLToPath(import.meta.url)),
      "moderation.functions.ts",
    );
    const source = readFileSync(moderationFunctionsPath, "utf8");
    assert.match(source, /requireAdminMiddleware/);
    assert.match(source, /adminSetUserModeration/);
  });
});
