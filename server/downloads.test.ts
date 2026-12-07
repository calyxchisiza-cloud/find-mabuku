import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { decideDownload, downloadCategoryFor, readGuestDownloadKeys, writeGuestDownloadKeys } from "./downloads.js";
import type { DownloadPolicy } from "./settings.js";

const basePolicy: DownloadPolicy = {
  mode: "limited",
  guestLimit: 2,
  memberLimit: 2,
  categories: { papers: "inherit", books: "inherit", guides: "inherit", syllabus: "inherit", other: "inherit" },
  since: new Date(0).toISOString(),
};

function decide(overrides: Partial<Parameters<typeof decideDownload>[0]> = {}) {
  return decideDownload({
    policy: basePolicy,
    category: "books",
    itemKey: "resource:1",
    isAdmin: false,
    signedIn: false,
    subscriber: false,
    guestKeys: [],
    memberUsed: 0,
    memberAlreadyDownloaded: false,
    ...overrides,
  });
}

describe("download categories", () => {
  it("maps papers and resource types to the owner's categories", () => {
    expect(downloadCategoryFor("paper")).toBe("papers");
    expect(downloadCategoryFor("resource", "textbook")).toBe("books");
    expect(downloadCategoryFor("resource", "workbook")).toBe("books");
    expect(downloadCategoryFor("resource", "course_material")).toBe("books");
    expect(downloadCategoryFor("resource", "revision_guide")).toBe("guides");
    expect(downloadCategoryFor("resource", "teacher_guide")).toBe("guides");
    expect(downloadCategoryFor("resource", "syllabus")).toBe("syllabus");
    expect(downloadCategoryFor("resource", "dictionary")).toBe("other");
  });
});

describe("download access", () => {
  it("lets everyone download when the site is free", () => {
    expect(decide({ policy: { ...basePolicy, mode: "free" }, guestKeys: ["paper:9", "paper:8"] }).allowed).toBe(true);
  });

  it("allows a guest inside the free limit", () => {
    const access = decide({ guestKeys: ["paper:9"] });
    expect(access.allowed).toBe(true);
    expect(access.reason).toBe("within_limit");
    expect(access.limit).toBe(2);
  });

  it("asks a guest to sign in once the limit is used", () => {
    const access = decide({ guestKeys: ["paper:9", "paper:8"] });
    expect(access.allowed).toBe(false);
    expect(access.code).toBe("signin_required");
    expect(access.used).toBe(2);
  });

  it("never charges a guest again for the same title", () => {
    const access = decide({ itemKey: "paper:9", guestKeys: ["paper:9", "paper:8"] });
    expect(access.allowed).toBe(true);
    expect(access.reason).toBe("already_downloaded");
  });

  it("blocks a signed-in member at the member limit", () => {
    const access = decide({ signedIn: true, memberUsed: 2 });
    expect(access.allowed).toBe(false);
    expect(access.code).toBe("subscription_required");
    expect(access.reason).toBe("member_limit");
  });

  it("lets a member re-download a title already counted", () => {
    const access = decide({ signedIn: true, memberUsed: 2, memberAlreadyDownloaded: true });
    expect(access.allowed).toBe(true);
    expect(access.reason).toBe("already_downloaded");
  });

  it("honours a Plus-only category even when the site is free", () => {
    const policy: DownloadPolicy = { ...basePolicy, mode: "free", categories: { ...basePolicy.categories, papers: "plus" } };
    const access = decide({ policy, category: "papers", itemKey: "paper:1" });
    expect(access.allowed).toBe(false);
    expect(access.code).toBe("subscription_required");
    expect(access.reason).toBe("plus");
  });

  it("keeps an always-free category open under a Plus-only site", () => {
    const policy: DownloadPolicy = { ...basePolicy, mode: "plus", categories: { ...basePolicy.categories, papers: "free" } };
    const access = decide({ policy, category: "papers", itemKey: "paper:1" });
    expect(access.allowed).toBe(true);
    expect(access.reason).toBe("free");
  });

  it("lets subscribers and admins bypass every gate", () => {
    expect(decide({ subscriber: true, guestKeys: ["paper:9", "paper:8"] }).allowed).toBe(true);
    expect(decide({ policy: { ...basePolicy, mode: "plus" }, isAdmin: true, signedIn: true }).reason).toBe("admin");
  });
});

describe("guest download cookie", () => {
  it("round-trips signed keys and rejects tampering", () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; } } as unknown as Response;
    writeGuestDownloadKeys(res, ["resource:1", "paper:2"]);
    const cookie = headers["set-cookie"].split(";")[0];
    const req = { headers: { cookie } } as unknown as Request;
    expect(readGuestDownloadKeys(req)).toEqual(["resource:1", "paper:2"]);

    const [name, value] = cookie.split("=");
    const tampered = { headers: { cookie: `${name}=${value}x` } } as unknown as Request;
    expect(readGuestDownloadKeys(tampered)).toEqual([]);
  });
});
