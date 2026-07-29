import { createFileRoute, redirect } from "@tanstack/react-router";

import { resolveThisWeekMangaSlug } from "@/features/catalogue/public-catalogue.functions";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

export const Route = createFileRoute("/discover/this-week")({
  preload: false,
  ssr: true,
  head: () => ({
    meta: [{ name: "robots", content: NOINDEX_ROBOTS }],
  }),
  loader: async () => {
    const result = await resolveThisWeekMangaSlug();

    if (!result.ok || !result.data.slug) {
      throw redirect({ to: "/browse", search: { page: 1 }, replace: true });
    }

    throw redirect({
      to: "/manga/$slug",
      params: { slug: result.data.slug },
      replace: true,
    });
  },
  component: () => null,
});
