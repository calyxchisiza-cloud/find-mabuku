import { useEffect, useState } from "react";
import { Cookie, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "mabuku.cookies.v1";

type Choice = "all" | "essential";

function currentChoice(): Choice | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "all" || value === "essential" ? value : null;
  } catch {
    return null;
  }
}

function injectAds() {
  const host = window as unknown as { __fmInjectAds?: () => void };
  host.__fmInjectAds?.();
}

export function CookieConsent() {
  const [pathname] = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (pathname.startsWith("/dashboard") || pathname.startsWith("/admin")) return;
    if (!currentChoice()) setOpen(true);
  }, [pathname]);

  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener("mabuku:cookie-settings", reopen);
    return () => window.removeEventListener("mabuku:cookie-settings", reopen);
  }, []);

  const choose = (choice: Choice) => {
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch {
      // Private mode can block storage; the choice still applies to this page.
    }
    if (choice === "all") injectAds();
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-[70] sm:inset-x-auto sm:bottom-5 sm:left-5 sm:max-w-md" role="dialog" aria-live="polite" aria-label="Cookie choices">
      <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_20px_60px_rgba(23,32,29,.18)]">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Cookie size={17} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-ink">Cookies keep the library free</p>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Essential cookies keep you signed in. Advertising cookies keep the library free and load unless you choose essential cookies only. You can change this any time from “Cookies” in the footer. Read the{" "}
              <Link href="/terms" className="font-semibold text-green underline underline-offset-2">terms</Link> and{" "}
              <Link href="/privacy" className="font-semibold text-green underline underline-offset-2">privacy policy</Link>.
            </p>
          </div>
          <button type="button" onClick={() => choose("essential")} className="rounded-md p-1 text-muted transition hover:text-ink" aria-label="Dismiss and use essential cookies only">
            <X size={15} />
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button className="h-10 flex-1 bg-green text-white hover:bg-green/90" onClick={() => choose("all")}>Accept all</Button>
          <Button variant="outline" className="h-10 flex-1" onClick={() => choose("essential")}>Essential only</Button>
        </div>
      </div>
    </div>
  );
}
