import { createStart } from "@tanstack/react-start";

import { getSecurityRequestMiddleware } from "./lib/security/security-middleware";

export const startInstance = createStart(() => ({
  requestMiddleware: getSecurityRequestMiddleware(),
}));
