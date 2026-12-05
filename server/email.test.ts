import { describe, expect, it } from "vitest";
import { formatMwk, renderEmail } from "./email.js";

describe("branded email", () => {
  const rendered = renderEmail({
    subject: "Wallet topped up — MK 5,000",
    eyebrow: "Payment receipt",
    heading: "Your wallet is topped up",
    paragraphs: ["MK 5,000 has been added to your wallet."],
    details: [
      { label: "Amount", value: formatMwk(5000) },
      { label: "Reference", value: "FMT-1" },
    ],
    cta: { label: "Open your wallet", url: "https://find-mabuku.vercel.app/dashboard?tab=money" },
  });

  it("renders the brand header and call to action", () => {
    expect(rendered.html).toContain("brand/find-mabuku-logo.png");
    expect(rendered.html).toContain("Open your wallet");
    expect(rendered.html).toContain("FMT-1");
    expect(rendered.subject).toContain("MK 5,000");
  });

  it("escapes html in user supplied content", () => {
    const unsafe = renderEmail({ subject: "Hi", heading: "A <b>bold</b> claim", paragraphs: ["<script>alert(1)</script>"] });
    expect(unsafe.html).not.toContain("<script>alert(1)</script>");
    expect(unsafe.html).toContain("&lt;script&gt;");
  });

  it("builds a plain text version with the same facts", () => {
    expect(rendered.text).toContain("Amount: MK 5,000");
    expect(rendered.text).toContain("https://find-mabuku.vercel.app/dashboard?tab=money");
  });
});
