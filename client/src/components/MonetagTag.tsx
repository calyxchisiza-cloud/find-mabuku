import { useEffect } from "react";
import { useLocation } from "wouter";

const TAG_ID = "monetag-tag";
const EXCLUDED = ["/dashboard", "/admin"];

// Monetag in-page push. Loaded lazily so dashboards and admin never request it,
// and only once per session because the tag renders itself after loading.
export function MonetagTag() {
  const [location] = useLocation();

  useEffect(() => {
    if (EXCLUDED.some((path) => location.startsWith(path))) return;
    if (document.getElementById(TAG_ID)) return;
    const script = document.createElement("script");
    script.id = TAG_ID;
    script.src = "https://quge5.com/88/tag.min.js";
    script.async = true;
    script.setAttribute("data-zone", "321051");
    script.setAttribute("data-cfasync", "false");
    document.head.appendChild(script);
  }, [location]);

  return null;
}
