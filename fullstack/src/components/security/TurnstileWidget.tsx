import { useEffect, useId, useRef } from "react";

import {
  getLocalTurnstileBypassToken,
  isTurnstileLocalTestMode,
  TURNSTILE_SCRIPT_ORIGIN,
} from "@/lib/security/turnstile-public";
import type { TurnstileAction } from "@/lib/security/turnstile.schemas";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      callback?: (token: string) => void;
      "error-callback"?: () => void;
      "expired-callback"?: () => void;
      theme?: "light" | "dark" | "auto";
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type TurnstileWidgetProps = {
  siteKey: string | null;
  action: TurnstileAction;
  onToken: (token: string | null) => void;
  resetSignal?: number;
  className?: string;
};

let scriptPromise: Promise<void> | null = null;

function readCspNonce(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return (
    document
      .querySelector('meta[property="csp-nonce"]')
      ?.getAttribute("content") ?? undefined
  );
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-nym-turnstile="1"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Turnstile script failed to load")),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = `${TURNSTILE_SCRIPT_ORIGIN}/turnstile/v0/api.js?render=explicit`;
    script.async = true;
    script.defer = true;
    script.dataset.nymTurnstile = "1";
    const nonce = readCspNonce();
    if (nonce) script.nonce = nonce;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Turnstile script failed to load"));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Managed Turnstile widget. Resets after every submission attempt via resetSignal.
 * Never treats a client-side callback as authorization — server must siteverify.
 */
export function TurnstileWidget({
  siteKey,
  action,
  onToken,
  resetSignal = 0,
  className,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const reactId = useId();
  const localBypass = isTurnstileLocalTestMode();
  const bypassToken = getLocalTurnstileBypassToken();

  useEffect(() => {
    if (!localBypass || !bypassToken) return;
    onToken(bypassToken);
    return () => {
      onToken(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onToken is stable enough via parent
  }, [localBypass, bypassToken, action, resetSignal]);

  useEffect(() => {
    if (localBypass) return;
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;

    void (async () => {
      try {
        await loadTurnstileScript();
        if (cancelled || !containerRef.current || !window.turnstile) return;

        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme: "auto",
          callback: (token) => {
            if (!cancelled) onToken(token);
          },
          "error-callback": () => {
            if (!cancelled) onToken(null);
          },
          "expired-callback": () => {
            if (!cancelled) onToken(null);
          },
        });
      } catch {
        if (!cancelled) onToken(null);
      }
    })();

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
    // Re-render widget when site key / action changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onToken is stable enough via parent
  }, [siteKey, action, reactId, localBypass]);

  useEffect(() => {
    if (!resetSignal) return;
    if (localBypass && bypassToken) {
      onToken(bypassToken);
      return;
    }
    onToken(null);
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetSignal, onToken, localBypass, bypassToken]);

  if (localBypass) {
    return (
      <p
        className={className ?? "text-sm text-muted-foreground"}
        data-turnstile-action={action}
        data-turnstile-local-bypass="1"
      >
        Local verification bypass is active.
      </p>
    );
  }

  if (!siteKey) {
    return (
      <p className={className ?? "text-sm text-muted-foreground"}>
        Verification is not configured for this environment.
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      data-turnstile-action={action}
    />
  );
}
