import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers.js";
import { isStorageGatewayKeyAllowed } from "./_core/storageProxy.js";
import { clientIp, consume, consumeShared, limitFromEnv, resetRateLimits } from "./_core/rateLimit.js";
import type { TrpcContext } from "./_core/context.js";

afterEach(() => { vi.unstubAllEnvs(); });

describe("storage proxy key allowlist", () => {
  it("blocks private files in every mode", () => {
    expect(isStorageGatewayKeyAllowed("private/invoices/a.pdf", "legacy_all")).toBe(false);
    expect(isStorageGatewayKeyAllowed("PRIVATE/a.pdf", "")).toBe(false);
  });

  it("blocks plain and encoded traversal", () => {
    expect(isStorageGatewayKeyAllowed("public/../private/x.pdf", "legacy_all")).toBe(false);
    expect(isStorageGatewayKeyAllowed("public/%2e%2e/private/x.pdf", "legacy_all")).toBe(false);
  });

  it("enforces strict public-only mode", () => {
    expect(isStorageGatewayKeyAllowed("public/resources/a.pdf", "strict_public_only")).toBe(true);
    expect(isStorageGatewayKeyAllowed("resources/a.pdf", "strict_public_only")).toBe(false);
  });

  it("allows non-private keys in legacy mode", () => {
    expect(isStorageGatewayKeyAllowed("resources/a.pdf", "legacy_all")).toBe(true);
    expect(isStorageGatewayKeyAllowed("resources/a.pdf", "")).toBe(true);
  });
});

describe("rate limiter", () => {
  beforeEach(() => resetRateLimits());

  it("allows up to the limit, then blocks", () => {
    const options = { limit: 2, windowMs: 60_000 };
    expect(consume("client", options)).toBe(true);
    expect(consume("client", options)).toBe(true);
    expect(consume("client", options)).toBe(false);
  });

  it("keeps separate counters per key", () => {
    expect(consume("a", { limit: 1, windowMs: 60_000 })).toBe(true);
    expect(consume("b", { limit: 1, windowMs: 60_000 })).toBe(true);
    expect(consume("a", { limit: 1, windowMs: 60_000 })).toBe(false);
  });

  it("prefers the IP Vercel sets over the client-controlled x-forwarded-for", () => {
    const req = { headers: { "x-forwarded-for": "1.2.3.4", "x-vercel-forwarded-for": "41.70.0.9" }, ip: "10.0.0.1" };
    expect(clientIp(req)).toBe("41.70.0.9");
    expect(clientIp({ headers: { "x-real-ip": "41.70.0.8", "x-forwarded-for": "1.2.3.4" }, ip: "" })).toBe("41.70.0.8");
    expect(clientIp({ headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" }, ip: "" })).toBe("1.2.3.4");
    expect(clientIp({ headers: {}, ip: "::ffff:10.0.0.5" })).toBe("10.0.0.5");
  });

  it("falls back to in-memory counting when there is no shared store", async () => {
    const options = { limit: 1, windowMs: 60_000 };
    expect(await consumeShared("shared-client", options)).toBe(true);
    expect(await consumeShared("shared-client", options)).toBe(false);
  });

  it("is disabled when the limit is zero", () => {
    for (let i = 0; i < 5; i++) expect(consume("client", { limit: 0, windowMs: 60_000 })).toBe(true);
  });

  it("reads limits from env with a fallback", () => {
    vi.stubEnv("TEST_LIMIT", "7");
    expect(limitFromEnv("TEST_LIMIT", 1)).toBe(7);
    vi.stubEnv("TEST_LIMIT", "not-a-number");
    expect(limitFromEnv("TEST_LIMIT", 3)).toBe(3);
  });
});

describe("submission guard", () => {
  const createCtx = (): TrpcContext => ({
    user: null,
    req: { protocol: "https", headers: {}, ip: "127.0.0.1" } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  });

  it("rejects a submission with neither a file nor a source link", async () => {
    resetRateLimits();
    const caller = appRouter.createCaller(createCtx());
    await expect(caller.papers.submit({
      title: "JCE Mathematics 2024",
      qualification: "Secondary school",
      form: "Form 2",
      subject: "Mathematics",
      year: 2024,
      paperType: "question_paper",
      sourceUrl: "",
      rightsConfirmed: true,
    })).rejects.toThrow("Add a file or a link");
  });

  it("rejects a submission without rights confirmation", async () => {
    resetRateLimits();
    const caller = appRouter.createCaller(createCtx());
    await expect(caller.papers.submit({
      title: "JCE Mathematics 2024",
      qualification: "Secondary school",
      form: "Form 2",
      subject: "Mathematics",
      year: 2024,
      paperType: "question_paper",
      sourceUrl: "https://example.com/paper.pdf",
      rightsConfirmed: false,
    })).rejects.toThrow("permission");
  });
});
