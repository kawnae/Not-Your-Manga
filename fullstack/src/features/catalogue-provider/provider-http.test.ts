import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

import { providerJsonRequest } from "./provider-http.server.ts";

describe("providerJsonRequest", () => {
  it("rejects non-HTTPS provider endpoints", async () => {
    await assert.rejects(providerJsonRequest("http://example.test/manga"), {
      code: "PROVIDER_BAD_RESPONSE",
    });
  });

  it("retries a transient provider response", async () => {
    let calls = 0;
    const fetchImpl = mock.fn<typeof fetch>(async () => {
      calls += 1;
      return calls === 1
        ? new Response(null, { status: 503 })
        : Response.json({ ok: true });
    });

    assert.deepEqual(
      await providerJsonRequest<{ ok: boolean }>(
        "https://example.test/manga",
        {},
        { fetchImpl },
      ),
      { ok: true },
    );
    assert.equal(fetchImpl.mock.callCount(), 2);
  });

  it("returns a structured rate-limit error", async () => {
    const fetchImpl = mock.fn<typeof fetch>(
      async () =>
        new Response(null, { status: 429, headers: { "retry-after": "0" } }),
    );
    await assert.rejects(
      providerJsonRequest(
        "https://example.test/manga",
        {},
        { fetchImpl, maxAttempts: 1 },
      ),
      { code: "PROVIDER_RATE_LIMITED", retryAfterSeconds: 0 },
    );
  });

  it("returns a structured timeout error", async () => {
    const fetchImpl = mock.fn<typeof fetch>(
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    await assert.rejects(
      providerJsonRequest(
        "https://example.test/slow",
        {},
        {
          fetchImpl,
          maxAttempts: 1,
          timeoutMs: 250,
        },
      ),
      { code: "PROVIDER_TIMEOUT" },
    );
  });
});
