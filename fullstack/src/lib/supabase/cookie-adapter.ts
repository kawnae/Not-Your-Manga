import type { CookieOptions } from "@supabase/ssr";

export type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

/**
 * Forward every Supabase cookie write, preserving all serialize options
 * (path, maxAge, expires, sameSite, secure, httpOnly, domain, …).
 */
export function writeCookiesToResponse(
  cookies: CookieToSet[],
  setCookie: (name: string, value: string, options: CookieOptions) => void,
): void {
  for (const { name, value, options } of cookies) {
    setCookie(name, value, options);
  }
}
