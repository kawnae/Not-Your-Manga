import { createFileRoute } from "@tanstack/react-router";

import {
  InformationSectionContent,
  InformationSidebar,
} from "@/components/information/InformationContent";
import { PublicPageShell } from "@/components/PublicPageShell";
import {
  getInformationSectionMeta,
  parseInformationSection,
} from "@/lib/information/sections";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

export const Route = createFileRoute("/information")({
  validateSearch: (search: Record<string, unknown>) => ({
    section: parseInformationSection(search.section),
  }),
  loader: ({ location }) => ({
    section: parseInformationSection(
      new URLSearchParams(location.searchStr).get("section"),
    ),
  }),
  head: ({ loaderData }) => {
    const section = loaderData?.section ?? "about";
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
  const { section } = Route.useSearch();
  const meta = getInformationSectionMeta(section);

  return (
    <PublicPageShell>
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12">
          <InformationSidebar activeSection={section} />
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground text-wrap-balance">
              {meta.title}
            </h1>
            <div className="mt-8 max-w-[75ch]">
              <InformationSectionContent section={section} />
            </div>
          </div>
        </div>
      </main>
    </PublicPageShell>
  );
}
