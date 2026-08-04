import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { CookieBanner } from "@/components/ui/cookie-banner";
import {
  hasCookieConsentDecision,
  setCookieConsent,
} from "@/lib/cookie-consent";

/**
 * Site cookie notice using the arunachalam/cookie-banner layout and animation,
 * with NotYourManga copy and consent persistence.
 */
export function CookieConsentBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Hydrate after mount so SSR markup stays empty and enter animation can play.
    setOpen(!hasCookieConsentDecision());
  }, []);

  return (
    <CookieBanner
      open={open}
      position="bottom"
      message={
        <>
          We use cookies for sign-in and preferences.{" "}
          <Link
            to="/information"
            search={{ section: "privacy" }}
            className="font-medium underline underline-offset-2"
          >
            Privacy Policy
          </Link>
        </>
      }
      onAccept={() => setCookieConsent("accepted")}
      onDecline={() => setCookieConsent("declined")}
    />
  );
}
