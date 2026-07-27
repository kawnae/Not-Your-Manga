import { createIsomorphicFn } from "@tanstack/react-start";

import { createSecurityRequestMiddleware } from "./create-security-middleware.server";

type SecurityMiddleware = ReturnType<typeof createSecurityRequestMiddleware>;

/**
 * Client receives an empty middleware list; server receives the full stack.
 * createIsomorphicFn splits implementations per environment at compile time.
 */
export const getSecurityRequestMiddleware = createIsomorphicFn()
  .client((): SecurityMiddleware => [])
  .server((): SecurityMiddleware => createSecurityRequestMiddleware());
