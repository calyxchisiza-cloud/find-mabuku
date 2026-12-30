import { describe, expect, it } from "vitest";
import { safeDocumentType } from "./_core/sourceProxy";
import { assertFileMatchesType, fileMatchesType, safeFileName } from "./routes/shared";

const pdf = Buffer.from("%PDF-1.7\n1 0 obj");
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const html = Buffer.from("<!doctype html><script>alert(1)</script>");

describe("upload content checks", () => {
  it("accepts real files of each allowed type", () => {
    expect(fileMatchesType(pdf, "application/pdf")).toBe(true);
    expect(fileMatchesType(png, "image/png")).toBe(true);
    expect(fileMatchesType(jpg, "image/jpeg")).toBe(true);
  });

  it("accepts a PDF whose header follows a little leading junk", () => {
    expect(fileMatchesType(Buffer.concat([Buffer.alloc(200, 0x20), pdf]), "application/pdf")).toBe(true);
  });

  it("refuses HTML, mismatched, empty and unknown files", () => {
    expect(fileMatchesType(html, "application/pdf")).toBe(false);
    expect(fileMatchesType(html, "image/png")).toBe(false);
    expect(fileMatchesType(png, "image/jpeg")).toBe(false);
    expect(fileMatchesType(Buffer.alloc(0), "application/pdf")).toBe(false);
    expect(fileMatchesType(html, "text/html")).toBe(false);
    expect(() => assertFileMatchesType(html, "application/pdf")).toThrow(/not a real PDF/);
  });

  it("strips path characters from file names", () => {
    expect(safeFileName("../../a b.pdf", "paper")).not.toMatch(/[/\\ ]/);
  });
});

describe("served document types", () => {
  it("keeps document types and drops parameters", () => {
    expect(safeDocumentType("application/pdf; charset=binary")).toBe("application/pdf");
    expect(safeDocumentType("IMAGE/PNG")).toBe("image/png");
  });

  it("serves missing and generic types as a plain download", () => {
    expect(safeDocumentType(null)).toBe("application/octet-stream");
    expect(safeDocumentType("binary/octet-stream")).toBe("application/octet-stream");
  });

  it("refuses anything a browser could run", () => {
    for (const type of ["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "text/javascript"]) {
      expect(safeDocumentType(type)).toBeNull();
    }
  });
});
