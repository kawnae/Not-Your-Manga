import { createFileRoute } from "@tanstack/react-router";

import {
  profileMediaMethodNotAllowed,
  serveProfileMedia,
} from "@/features/profile-media/profile-media.handlers.server";

const serve = ({
  request,
  params,
}: {
  request: Request;
  params: { userId: string };
}) => serveProfileMedia({ request, userId: params.userId, kind: "avatar" });

export const Route = createFileRoute("/media/profiles/$userId/avatar")({
  server: {
    handlers: {
      GET: serve,
      HEAD: serve,
      POST: async () => profileMediaMethodNotAllowed("GET, HEAD"),
      PUT: async () => profileMediaMethodNotAllowed("GET, HEAD"),
      PATCH: async () => profileMediaMethodNotAllowed("GET, HEAD"),
      DELETE: async () => profileMediaMethodNotAllowed("GET, HEAD"),
    },
  },
});
