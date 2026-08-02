import { FileText } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createFileRoute } from "@tanstack/react-router";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  InformationSectionContent,
  InformationSidebar,
} from "@/components/information/InformationContent";
import { PublicPageShell } from "@/components/PublicPageShell";
import { BlurFade } from "@/components/ui/blur-fade";
import {
  getInformationSectionMeta,
  LEGAL_LAST_UPDATED,
  parseInformationSection,
  type InformationSection,
} from "@/lib/information/sections";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

const SECTION_MOTION_S = 0.18;
const HEIGHT_MOTION_S = 0.22;

export const Route = createFileRoute("/information")({
  validateSearch: (search: Record<string, unknown>) => ({
    section: parseInformationSection(search.section),
  }),
  head: ({ match }) => {
    const section = match.search.section;
    const meta = getInformationSectionMeta(section);
    const title = `${meta.title} — NotYourManga`;
    const canonical = toAbsolutePublicUrl(
      `/information?section=${encodeURIComponent(section)}`,
    );

    return {
      meta: [
        { title },
        { name: "description", content: meta.description },
        { property: "og:title", content: title },
        { property: "og:description", content: meta.description },
        { property: "og:url", content: canonical },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: InformationPage,
});

function InformationPage() {
  const { section: searchSection } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [section, setSection] = useState(searchSection);

  useEffect(() => {
    setSection(searchSection);
  }, [searchSection]);

  const meta = getInformationSectionMeta(section);
  const showUpdatedMeta = hasUpdatedMeta(section);

  function selectSection(next: InformationSection) {
    if (next === section) return;
    setSection(next);
    void navigate({
      search: { section: next },
      replace: true,
    });
  }

  return (
    <PublicPageShell>
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(11rem,13.5rem)_minmax(0,1fr)] lg:gap-0">
          <div className="border-b border-black/10 pb-6 dark:border-white/10 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-8">
            <InformationSidebar
              activeSection={section}
              onSelect={selectSection}
            />
          </div>
          <div className="min-w-0 lg:pl-10 xl:pl-12">
            <SmoothSectionHeight dependency={section}>
              <AnimatePresence mode="wait" initial={false}>
                <BlurFade
                  key={section}
                  direction="up"
                  offset={4}
                  duration={SECTION_MOTION_S}
                  delay={0}
                  className="w-full"
                >
                  <h1 className="font-display text-4xl font-semibold text-foreground text-wrap-balance sm:text-5xl">
                    {meta.title}
                  </h1>
                  {showUpdatedMeta ? (
                    <p className="mt-3 flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                      <FileText
                        className="size-4 shrink-0"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      <span>Updated {LEGAL_LAST_UPDATED}</span>
                    </p>
                  ) : null}
                  <div className="mt-8 w-full">
                    <InformationSectionContent section={section} />
                  </div>
                </BlurFade>
              </AnimatePresence>
            </SmoothSectionHeight>
          </div>
        </div>
      </main>
    </PublicPageShell>
  );
}

function SmoothSectionHeight({
  children,
  dependency,
}: {
  children: ReactNode;
  dependency: string;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const syncHeight = () => {
      setHeight(el.getBoundingClientRect().height);
    };

    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [dependency]);

  if (reduceMotion) {
    return <div>{children}</div>;
  }

  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={{
        duration: HEIGHT_MOTION_S,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="overflow-hidden"
    >
      <div ref={contentRef}>{children}</div>
    </motion.div>
  );
}

function hasUpdatedMeta(section: InformationSection): boolean {
  return section === "faq" || section === "terms" || section === "privacy";
}
