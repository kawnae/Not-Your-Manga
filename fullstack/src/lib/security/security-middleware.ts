import { createIsomorphicFn } from "@tanstack/react-start";

import type { createSecurityRequestMiddleware } from "./create-security-middleware.server";

type SecurityMiddleware = ReturnType<typeof createSecurityRequestMiddleware>;

/**
 * Isolates *.server imports from start.ts client analysis.
 * Client receives an empty middleware list; server receives the full stack.
 */
export const getSecurityRequestMiddleware = createIsomorphicFn()
  .client((): SecurityMiddleware => [])
  .server((): SecurityMiddleware => {
    // Synchronous require keeps createStart middleware sync and avoids pulling
    // *.server modules into the client graph via static imports from start.ts.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- isomorphic server boundary
    const mod = require("./create-security-middleware.server") as {
      createSecurityRequestMiddleware: typeof createSecurityRequestMiddleware;
    };
    return mod.createSecurityRequestMiddleware();
  });
