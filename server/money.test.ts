import { describe, expect, it } from "vitest";
import { applyDiscount, normalizeDiscountCode } from "./discounts.js";
import { signWebhookPayload } from "./developers.js";

describe("discount codes", () => {
  it("normalises typed codes", () => {
    expect(normalizeDiscountCode("  mabuku-2026  ")).toBe("MABUKU-2026");
    expect(normalizeDiscountCode("fifty%off!")).toBe("FIFTYOFF");
  });

  it("applies percent codes rounded down", () => {
    expect(applyDiscount({ kind: "percent", value: 10 }, 5_000)).toEqual({ amountMwk: 5_000, discountMwk: 500, finalMwk: 4_500 });
    expect(applyDiscount({ kind: "percent", value: 15 }, 4_999)).toEqual({ amountMwk: 4_999, discountMwk: 749, finalMwk: 4_250 });
  });

  it("never discounts more than the amount charged", () => {
    expect(applyDiscount({ kind: "fixed", value: 9_000 }, 5_000)).toEqual({ amountMwk: 5_000, discountMwk: 5_000, finalMwk: 0 });
    expect(applyDiscount({ kind: "percent", value: 100 }, 15_000).finalMwk).toBe(0);
  });
});

describe("webhook signatures", () => {
  it("signs the timestamp and body together", () => {
    const first = signWebhookPayload("whsec_test", "1700000000", '{"event":"item.published"}');
    const second = signWebhookPayload("whsec_test", "1700000000", '{"event":"item.published"}');
    const different = signWebhookPayload("whsec_test", "1700000001", '{"event":"item.published"}');
    expect(first).toBe(second);
    expect(first).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(first).not.toBe(different);
  });
});
