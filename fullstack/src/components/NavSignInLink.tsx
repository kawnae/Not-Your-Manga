import { useLayoutEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

/**
 * Survives SiteHeader remounts during client navigations. Browsers often do
 * not report :hover on a freshly mounted node under the cursor, so we keep
 * this module flag from pointerenter/pointerdown instead.
 */
let pointerInsideSignIn = false;

/**
 * Header Sign-in control. Keeps the arrow-reveal hover pose across route
 * remounts when the pointer is still over the button after navigation.
 */
export function NavSignInLink() {
  const [hovered, setHovered] = useState(() => pointerInsideSignIn);
  const [instant, setInstant] = useState(() => pointerInsideSignIn);

  useLayoutEffect(() => {
    if (!pointerInsideSignIn) return;
    setHovered(true);
    setInstant(true);
  }, []);

  return (
    <Link
      to="/sign-in"
      search={{
        redirect: undefined,
        error: undefined,
        message: undefined,
      }}
      className={cn(
        "nym-nav-sign-in",
        hovered && "nym-nav-sign-in--hovered",
        instant && "nym-nav-sign-in--instant",
      )}
      onPointerEnter={() => {
        const resume = pointerInsideSignIn;
        pointerInsideSignIn = true;
        setHovered(true);
        // Remount under the cursor can synthesize pointerenter — keep instant
        // so the enter animation does not replay.
        setInstant(resume);
      }}
      onPointerLeave={() => {
        pointerInsideSignIn = false;
        setHovered(false);
        setInstant(false);
      }}
      onPointerDown={() => {
        pointerInsideSignIn = true;
        setHovered(true);
      }}
    >
      <span>Sign in</span>
    </Link>
  );
}
