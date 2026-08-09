import { createFileRoute } from "@tanstack/react-router";

import {
  mutateOwnProfileMedia,
  profileMediaMethodNotAllowed,
} from "@/features/profile-media/profile-media.handlers.server";

export const Route = createFileRoute("/media/profile/cover")({
  server: {
    handlers: {
      POST: ({ request }) => mutateOwnProfileMedia({ request, kind: "cover" }),
      DELETE: ({ request }) =>
        mutateOwnProfileMedia({ request, kind: "cover" }),
      GET: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      HEAD: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      PUT: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      PATCH: async () => profileMediaMethodNotAllowed("POST, DELETE"),
    },
  },
});
