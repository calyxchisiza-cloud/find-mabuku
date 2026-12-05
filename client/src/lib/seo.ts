import { useEffect } from "react";

const SITE_URL = "https://find-mabuku.vercel.app";

type SeoInput = {
  title: string;
  description: string;
  /** Canonical path for this page, e.g. "/library" or "/read/paper/36". Defaults to the current URL. */
  canonicalPath?: string;
  noindex?: boolean;
};

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.rel = "canonical";
    document.head.appendChild(el);
  }
  el.href = href;
}

export function useSeo({ title, description, canonicalPath, noindex = false }: SeoInput) {
  useEffect(() => {
    const path = canonicalPath ?? `${window.location.pathname}${window.location.search}`;
    const url = `${SITE_URL}${path}`;
    document.title = title;
    upsertMeta("name", "description", description);
    upsertCanonical(url);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:url", url);
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);

    const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (noindex) {
      const tag = robots ?? document.createElement("meta");
      if (!robots) {
        tag.name = "robots";
        document.head.appendChild(tag);
      }
      tag.content = "noindex, nofollow";
    } else if (robots) {
      robots.remove();
    }
  }, [title, description, canonicalPath, noindex]);
}

export function itemSeo(item: { key: string; itemType?: "paper" | "resource"; id?: number; title: string; kindLabel: string; form: string; subject: string; description: string | null }) {
  const context = [item.form, item.subject].filter(Boolean).join(" ");
  return {
    title: `${item.title} — ${context || item.kindLabel} | Find Mabuku`,
    description:
      item.description?.trim() ||
      `Free ${item.kindLabel.toLowerCase()} for ${context || "Malawi learners"}. Read it in the site, download the PDF, or save it to your shelf on Find Mabuku.`,
    canonicalPath: item.itemType && item.id ? `/read/${item.itemType}/${item.id}` : `/library?item=${item.key}`,
  };
}
