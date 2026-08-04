import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  COOKIE_CONSENT_STORAGE_KEY,
  hasCookieConsentDecision,
  isCookieConsentDecision,
  readCookieConsent,
  setCookieConsent,
} from "./cookie-consent.ts";

type FakeStorage = {
  store: Map<string, string>;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function createFakeStorage(): FakeStorage {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

describe("cookie consent helpers", () => {
  it("validates stored decision values", () => {
    assert.equal(isCookieConsentDecision("accepted"), true);
    assert.equal(isCookieConsentDecision("declined"), true);
    assert.equal(isCookieConsentDecision("maybe"), false);
    assert.equal(isCookieConsentDecision(null), false);
  });

  it("reads and writes consent through localStorage", () => {
    const localStorage = createFakeStorage();
    const previousWindow = (globalThis as { window?: unknown }).window;
    const previousLocalStorage = (
      globalThis as unknown as { localStorage?: FakeStorage }
    ).localStorage;

    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: { localStorage },
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: localStorage,
    });

    try {
      assert.equal(readCookieConsent(), null);
      assert.equal(hasCookieConsentDecision(), false);

      setCookieConsent("accepted");
      assert.equal(
        localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY),
        "accepted",
      );
      assert.equal(readCookieConsent(), "accepted");
      assert.equal(hasCookieConsentDecision(), true);

      setCookieConsent("declined");
      assert.equal(readCookieConsent(), "declined");

      localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, "bogus");
      assert.equal(readCookieConsent(), null);
      assert.equal(hasCookieConsentDecision(), false);
    } finally {
      if (previousWindow === undefined) {
        Reflect.deleteProperty(globalThis, "window");
      } else {
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          writable: true,
          value: previousWindow,
        });
      }
      if (previousLocalStorage === undefined) {
        Reflect.deleteProperty(globalThis, "localStorage");
      } else {
        Object.defineProperty(globalThis, "localStorage", {
          configurable: true,
          writable: true,
          value: previousLocalStorage,
        });
      }
    }
  });
});
