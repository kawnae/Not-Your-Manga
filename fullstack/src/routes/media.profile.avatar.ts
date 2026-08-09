import { createFileRoute } from "@tanstack/react-router";

import {
  mutateOwnProfileMedia,
  profileMediaMethodNotAllowed,
} from "@/features/profile-media/profile-media.handlers.server";

export const Route = createFileRoute("/media/profile/avatar")({
  server: {
    handlers: {
      POST: ({ request }) => mutateOwnProfileMedia({ request, kind: "avatar" }),
      DELETE: ({ request }) =>
        mutateOwnProfileMedia({ request, kind: "avatar" }),
      GET: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      HEAD: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      PUT: async () => profileMediaMethodNotAllowed("POST, DELETE"),
      PATCH: async () => profileMediaMethodNotAllowed("POST, DELETE"),
    },
  },
});
