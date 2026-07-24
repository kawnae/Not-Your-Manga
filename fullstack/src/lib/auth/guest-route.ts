import { redirect } from "@tanstack/react-router";

import { getCurrentUser } from "@/lib/auth.functions";

/**
 * Guest-only routes (sign-in / sign-up): send authenticated users away
 * before the page renders. Incomplete profiles → onboarding; else → library.
 */
export async function assertGuestRoute(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  if (!user.profileComplete) {
    throw redirect({ to: "/onboarding/profile" });
  }

  throw redirect({ to: "/library", search: { tab: undefined } });
}
