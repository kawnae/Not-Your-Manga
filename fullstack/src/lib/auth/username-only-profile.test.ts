import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { mapAuthUser } from "./types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "../../../..");

function readRepoFile(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

describe("mapAuthUser", () => {
  it("treats a username as a complete profile", () => {
    const user = mapAuthUser({
      id: "user-1",
      email: "reader@example.com",
      profile: { username: "reader_01" },
    });

    assert.equal(user.username, "reader_01");
    assert.equal(user.profileComplete, true);
    assert.equal(user.initial, "R");
    assert.equal(user.avatarUrl, "/media/profiles/user-1/avatar");
    assert.equal(user.profileCoverUrl, "/media/profiles/user-1/cover");
  });

  it("keeps OAuth users without a username incomplete", () => {
    const user = mapAuthUser({
      id: "user-2",
      email: "oauth@example.com",
      profile: { username: null },
    });

    assert.equal(user.profileComplete, false);
    assert.equal(user.initial, "O");
  });

  it("falls back from username to email to question mark for initials", () => {
    assert.equal(
      mapAuthUser({
        id: "user-3",
        email: "fallback@example.com",
        profile: null,
      }).initial,
      "F",
    );

    assert.equal(
      mapAuthUser({
        id: "user-4",
        email: "",
        profile: null,
      }).initial,
      "?",
    );
  });
});

describe("username-only profile sources", () => {
  it("keeps display-name fields out of generated database types", () => {
    const generated = readRepoFile("fullstack/src/types/database.generated.ts");
    const profilesBlock = generated.match(
      /profiles:\s*\{[\s\S]*?Relationships:\s*\[\]/,
    );

    assert.ok(profilesBlock, "profiles block missing from generated types");
    assert.doesNotMatch(profilesBlock[0], /\bdisplay_name\b/);
  });

  it("removes display-name inputs from sign-up and onboarding routes", () => {
    const signUp = readRepoFile("fullstack/src/routes/sign-up.tsx");
    const onboarding = readRepoFile(
      "fullstack/src/routes/_authenticated/onboarding.profile.tsx",
    );

    assert.doesNotMatch(signUp, /displayName|Display name|display name/);
    assert.doesNotMatch(onboarding, /displayName|Display name|display name/);
  });

  it("updates the forward-only migration for username-only profiles", () => {
    const migration = readRepoFile(
      "supabase/migrations/20260804090000_username_only_profiles.sql",
    );

    assert.match(migration, /drop column if exists display_name/i);
    assert.match(migration, /raw_user_meta_data.*- 'display_name'/i);
    assert.match(migration, /insert into public\.profiles \(id, username\)/i);
    assert.match(
      migration,
      /grant update \(username\) on table public\.profiles/i,
    );
  });

  it("keeps username-or-email sign-in resolution in server auth", () => {
    const authFns = readRepoFile("fullstack/src/lib/auth.functions.ts");

    assert.match(authFns, /resolveEmailByUsername/);
    assert.match(authFns, /looksLikeEmail\(identifier\)/);
    assert.match(authFns, /signInWithPassword/);
  });
});
