import { createFileRoute, redirect } from "@tanstack/react-router";

import { getCurrentManga } from "@/features/catalogue/catalogue.functions";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

export const Route = createFileRoute("/discover/this-week")({
  preload: false,
  ssr: true,
  head: () => ({
    meta: [{ name: "robots", content: NOINDEX_ROBOTS }],
  }),
  loader: async () => {
    const slug =
      (
        await getCurrentManga({ data: { page: 1, pageSize: 1 } }).catch(
          () => null,
        )
      )?.items[0]?.slug ?? null;

    if (!slug) {
      throw redirect({ to: "/browse", search: { page: 1 }, replace: true });
    }

    throw redirect({
      to: "/manga/$slug",
      params: { slug },
      replace: true,
    });
  },
  component: () => null,
});
