import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type TransitionEvent,
} from "react";

import {
  buildLoaderFillClipPath,
  buildPreservedRouteUrl,
  getNextLoaderProgress,
  getRevealTiming,
  PUBLIC_DOCUMENT_LOADER_BRAND_NAME,
  PUBLIC_DOCUMENT_LOADER_FAILSAFE_MS,
  PUBLIC_DOCUMENT_LOADER_LABEL,
  PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_MS,
  PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_REDUCED_MS,
  type PublicDocumentLoaderPhase,
  shouldRenderPublicDocumentLoader,
  shouldShowPublicDocumentLoader,
} from "@/lib/public-loader";

type LoaderRunState = {
  visible: boolean;
  phase: PublicDocumentLoaderPhase;
  progress: number;
  runId: number;
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function waitForFonts(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return Promise.resolve();
  }

  return Promise.race([
    (document.fonts.ready as Promise<unknown>).then(() => undefined),
    wait(2000),
  ]);
}

function isCriticalImage(
  img: HTMLImageElement,
  viewportHeight: number,
): boolean {
  if (img.loading === "lazy") return false;

  const rect = img.getBoundingClientRect();
  const hasVisibleArea = rect.width > 0 && rect.height > 0;

  if (!hasVisibleArea) return false;

  return rect.top < viewportHeight * 1.1 && rect.bottom > 0;
}

function waitForImage(img: HTMLImageElement): Promise<void> {
  if (img.complete) {
    if (img.naturalWidth > 0 && "decode" in img) {
      return img.decode().catch(() => undefined);
    }
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const finish = () => {
      img.removeEventListener("load", finish);
      img.removeEventListener("error", finish);
      resolve();
    };

    img.addEventListener("load", finish, { once: true });
    img.addEventListener("error", finish, { once: true });
  });
}

async function waitForCriticalAssets(): Promise<void> {
  await nextFrame();

  const root = document.getElementById("main-content") ?? document.body;
  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const images = Array.from(root.querySelectorAll("img")).filter((img) =>
    isCriticalImage(img, viewportHeight),
  );

  await Promise.race([
    Promise.all([waitForFonts(), ...images.map(waitForImage)]),
    wait(3000),
  ]);
}

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReducedMotion(query.matches);

    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  return reducedMotion;
}

function getInitialLoaderState(pathname: string): LoaderRunState {
  const visible = shouldShowPublicDocumentLoader(pathname);

  return {
    visible,
    phase: visible ? "loading" : "hidden",
    progress: visible ? 0 : 100,
    runId: visible ? 1 : 0,
  };
}

const REVEAL_PANELS = ["left", "center", "right"] as const;

const WORDMARK_TYPE_STYLE = {
  fontSize: "clamp(2rem, 5.8vw, 2.85rem)",
  letterSpacing: "0.01em",
} as const;

export function PublicDocumentLoader({ pathname }: { pathname: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const isHomeDocumentPath = shouldShowPublicDocumentLoader(pathname);
  const [{ visible, phase, progress, runId }, setRunState] =
    useState<LoaderRunState>(() => getInitialLoaderState(pathname));
  const targetProgressRef = useRef(progress);
  const progressRef = useRef(progress);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const fillLayerRef = useRef<HTMLSpanElement | null>(null);
  const revealFinishedRef = useRef(false);
  const cycleActiveRef = useRef(false);

  progressRef.current = progress;

  const preservedRoute = (() => {
    if (typeof window === "undefined") return pathname;

    return buildPreservedRouteUrl(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    );
  })();

  const revealTiming = getRevealTiming(reducedMotion);
  const isRevealing = phase === "revealing";
  const isFilling = phase === "loading";
  const fillClipPath = buildLoaderFillClipPath(isFilling ? progress : 100, 0, {
    reducedMotion: true,
  });
  const fillIsComplete = !isFilling || progress >= 100;
  // At 100%, drop clip-path so glyph overflow cannot be masked away.
  const fillLayerClipPath = fillIsComplete ? "none" : fillClipPath;
  const fillMotionTransition = isFilling
    ? reducedMotion
      ? "clip-path 60ms linear, -webkit-clip-path 60ms linear"
      : "none"
    : "none";

  useEffect(() => {
    if (isHomeDocumentPath) return;

    targetProgressRef.current = 100;
    cycleActiveRef.current = false;
    setRunState({
      visible: false,
      phase: "hidden",
      progress: 100,
      runId: 0,
    });
  }, [isHomeDocumentPath]);

  useEffect(() => {
    if (!visible) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusOverlay = () => {
      overlayRef.current?.focus({ preventScroll: true });
    };

    focusOverlay();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        event.preventDefault();
        focusOverlay();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [visible]);

  useLayoutEffect(() => {
    if (phase !== "loading" || !visible) return;

    const fillLayer = fillLayerRef.current;
    if (!fillLayer) return;

    const clip = buildLoaderFillClipPath(progressRef.current, 0, {
      reducedMotion: true,
    });
    fillLayer.style.clipPath = clip;
    fillLayer.style.setProperty("-webkit-clip-path", clip);
  }, [phase, visible, runId]);

  useEffect(() => {
    if (phase !== "loading" || reducedMotion || !visible) {
      return;
    }

    let frame = 0;
    const tick = (time: number) => {
      const fillLayer = fillLayerRef.current;
      if (fillLayer) {
        if (progressRef.current >= 100) {
          fillLayer.style.clipPath = "none";
          fillLayer.style.setProperty("-webkit-clip-path", "none");
        } else {
          const clip = buildLoaderFillClipPath(
            progressRef.current,
            time / 420,
            {
              reducedMotion: false,
            },
          );
          fillLayer.style.clipPath = clip;
          fillLayer.style.setProperty("-webkit-clip-path", clip);
        }
      }
      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [phase, reducedMotion, visible, runId]);

  useEffect(() => {
    if (!visible || !isHomeDocumentPath) return;

    let active = true;
    cycleActiveRef.current = true;
    revealFinishedRef.current = false;
    const minVisibleMs = reducedMotion
      ? PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_REDUCED_MS
      : PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_MS;
    const startedAt = performance.now();
    const reveal = getRevealTiming(reducedMotion);

    targetProgressRef.current = 0;

    const ticker = window.setInterval(
      () => {
        setRunState((current) => {
          const nextProgress = getNextLoaderProgress(
            current.progress,
            targetProgressRef.current,
          );

          if (nextProgress === current.progress) return current;
          progressRef.current = nextProgress;
          return { ...current, progress: nextProgress };
        });
      },
      reducedMotion ? 48 : 32,
    );

    const waitUntilProgressComplete = async () => {
      targetProgressRef.current = 100;

      while (active && progressRef.current < 100) {
        await wait(16);
      }

      if (!active) return;

      progressRef.current = 100;
      setRunState((current) => ({
        ...current,
        progress: 100,
      }));
    };

    let revealKickoffTimer: number | null = null;

    const finishReveal = () => {
      if (!active || revealFinishedRef.current) return;
      revealFinishedRef.current = true;
      cycleActiveRef.current = false;
      setRunState((current) => ({
        ...current,
        visible: false,
        phase: "hidden",
      }));
    };

    const beginReveal = () => {
      if (!active || revealFinishedRef.current) return;
      setRunState((current) => {
        if (current.phase === "revealing" || current.phase === "hidden") {
          return current;
        }
        return {
          ...current,
          phase: "revealing",
          progress: 100,
        };
      });
    };

    const finish = async () => {
      const elapsed = performance.now() - startedAt;
      if (elapsed < minVisibleMs) {
        await wait(minVisibleMs - elapsed);
      }

      if (!active) return;

      await waitUntilProgressComplete();
      if (!active) return;

      const fillLayer = fillLayerRef.current;
      if (fillLayer) {
        fillLayer.style.clipPath = "none";
        fillLayer.style.setProperty("-webkit-clip-path", "none");
      }

      // Commit the completed 100% visual, then begin reveal without an artificial hold.
      setRunState((current) => ({
        ...current,
        progress: 100,
      }));

      if (revealKickoffTimer !== null) {
        window.clearTimeout(revealKickoffTimer);
      }
      revealKickoffTimer = window.setTimeout(() => {
        beginReveal();
      }, 32);

      await wait(reveal.totalMs + 120);
      finishReveal();
    };

    const run = async () => {
      // Arm fail-safe immediately so a throttled rAF cannot trap progress at 0.
      let finished = false;
      const failsafe = window.setTimeout(() => {
        if (finished || !active) return;
        finished = true;
        void finish();
      }, PUBLIC_DOCUMENT_LOADER_FAILSAFE_MS);

      try {
        targetProgressRef.current = 14;
        await wait(reducedMotion ? 20 : 40);
        if (!active) return;

        targetProgressRef.current = 33;
        await wait(reducedMotion ? 20 : 40);
        if (!active) return;

        targetProgressRef.current = 57;
        await wait(reducedMotion ? 20 : 40);
        if (!active) return;

        targetProgressRef.current = 92;
        await waitForCriticalAssets();
      } finally {
        window.clearTimeout(failsafe);
      }

      if (!active || finished) return;

      finished = true;
      void finish();
    };

    void run();

    return () => {
      active = false;
      cycleActiveRef.current = false;
      window.clearInterval(ticker);
      if (revealKickoffTimer !== null) {
        window.clearTimeout(revealKickoffTimer);
      }
    };
  }, [isHomeDocumentPath, reducedMotion, runId, visible]);

  const handlePanelTransitionEnd = (
    event: TransitionEvent<HTMLDivElement>,
    panelIndex: number,
  ) => {
    if (event.propertyName !== "transform") return;
    if (panelIndex !== REVEAL_PANELS.length - 1) return;
    if (phase !== "revealing") return;

    setRunState((current) => {
      if (current.phase !== "revealing" || !current.visible) return current;
      revealFinishedRef.current = true;
      cycleActiveRef.current = false;
      return {
        ...current,
        visible: false,
        phase: "hidden",
      };
    });
  };

  if (!shouldRenderPublicDocumentLoader(pathname, visible)) {
    return null;
  }

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={PUBLIC_DOCUMENT_LOADER_LABEL}
      data-loader-phase={phase}
      data-preserved-route={preservedRoute}
      data-loader-progress={progress}
      className="fixed inset-0 z-[80] overflow-hidden outline-none"
      style={{
        height: "100dvh",
        width: "100%",
        pointerEvents: "auto",
        touchAction: "none",
      }}
    >
      <div
        className="absolute inset-0 flex"
        aria-hidden="true"
        data-loader-panels=""
      >
        {REVEAL_PANELS.map((panel, index) => (
          <div
            key={panel}
            data-loader-panel={panel}
            className="h-full bg-white"
            style={{
              width: "calc(33.333333% + 2px)",
              marginRight:
                index < REVEAL_PANELS.length - 1 ? "-2px" : undefined,
              transform: isRevealing
                ? "translate3d(0, -100%, 0)"
                : "translate3d(0, 0, 0)",
              transition: `transform ${revealTiming.durationMs}ms ${revealTiming.easing} ${index * revealTiming.staggerMs}ms`,
              willChange: isRevealing ? "transform" : undefined,
            }}
            onTransitionEnd={(event) => handlePanelTransitionEnd(event, index)}
          />
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        style={{
          paddingTop: "max(1.25rem, env(safe-area-inset-top))",
          paddingRight: "max(1rem, env(safe-area-inset-right))",
          paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
          paddingLeft: "max(1rem, env(safe-area-inset-left))",
          transform: isRevealing
            ? "translate3d(0, -100%, 0)"
            : "translate3d(0, 0, 0)",
          opacity: isRevealing ? 0.88 : 1,
          transition: isRevealing
            ? `transform ${revealTiming.durationMs}ms ${revealTiming.easing} ${revealTiming.staggerMs}ms, opacity ${Math.max(180, revealTiming.durationMs - 120)}ms ${revealTiming.easing} ${revealTiming.staggerMs}ms`
            : "none",
          willChange: isRevealing ? "transform, opacity" : undefined,
        }}
      >
        <div
          className="flex flex-col items-center"
          style={{ gap: "clamp(0.7rem, 1.6vw, 1rem)" }}
          data-loader-composition=""
        >
          <div
            className="flex max-w-[min(100%,42rem)] items-center whitespace-nowrap"
            style={{
              gap: "clamp(0.45rem, 1.4vw, 0.85rem)",
            }}
            data-loader-lockup=""
          >
            <img
              src="/brand/nym-logo-light.svg"
              alt=""
              aria-hidden="true"
              width={48}
              height={48}
              className="shrink-0 object-contain"
              style={{
                width: "clamp(1.85rem, 5.2vw, 2.65rem)",
                height: "clamp(1.85rem, 5.2vw, 2.65rem)",
              }}
              data-loader-logo=""
            />

            <div
              role="progressbar"
              aria-label={PUBLIC_DOCUMENT_LOADER_LABEL}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="nym-loader-word-mask nym-brand-wordmark--lockup"
              data-loader-word=""
            >
              <span className="sr-only">
                {PUBLIC_DOCUMENT_LOADER_BRAND_NAME}
              </span>

              <span
                aria-hidden="true"
                className="nym-brand-wordmark font-brand nym-loader-word-layer block text-black"
                style={WORDMARK_TYPE_STYLE}
                data-loader-word-base=""
              >
                {PUBLIC_DOCUMENT_LOADER_BRAND_NAME}
              </span>

              <span
                ref={fillLayerRef}
                aria-hidden="true"
                className="nym-brand-wordmark font-brand nym-loader-word-layer nym-loader-word-fill block"
                style={{
                  ...WORDMARK_TYPE_STYLE,
                  color: "var(--loader-brand)",
                  clipPath: fillLayerClipPath,
                  WebkitClipPath: fillLayerClipPath,
                  transition: fillMotionTransition,
                }}
                data-loader-word-fill=""
                data-loader-fill-complete={fillIsComplete ? "true" : "false"}
              >
                {PUBLIC_DOCUMENT_LOADER_BRAND_NAME}
              </span>
            </div>
          </div>

          <p
            aria-hidden="true"
            data-loader-percent=""
            className="font-sans font-medium tabular-nums text-black"
            style={{
              fontSize: "clamp(0.875rem, 0.8rem + 0.2vw, 1rem)",
              fontVariantNumeric: "tabular-nums",
              color: "#000000",
              minWidth: "4ch",
              textAlign: "center",
            }}
          >
            {progress}%
          </p>
        </div>
      </div>
    </div>
  );
}
