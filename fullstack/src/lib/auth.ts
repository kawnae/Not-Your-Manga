import { useEffect, useState } from "react";

export type AuthUser = {
  name: string;
  email: string;
  initial: string;
};

const KEY = "notyourmanga-auth";
const EVENT = "notyourmanga-auth-change";

function read(): AuthUser | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function signIn(user: { name?: string; email: string }) {
  const name = user.name?.trim() || user.email.split("@")[0];
  const u: AuthUser = {
    name,
    email: user.email,
    initial: (name[0] || "?").toUpperCase(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(u));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
  return u;
}

export function signOut() {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUser(read());
    const handler = () => setUser(read());
    window.addEventListener(EVENT, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  return { user, mounted };
}
