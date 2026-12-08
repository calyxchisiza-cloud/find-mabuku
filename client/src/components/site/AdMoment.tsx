import { BadgeCheck, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";

const HOLD_SECONDS = 3;
const FORCED_KEY = "mabuku.ads.forced";

type Moment = { id: number; resolve: () => void };

let presentMoment: ((moment: Moment) => void) | null = null;
let sequence = 0;
type AdsMode = "many" | "few" | "none";

let adsModeCache: Promise<AdsMode> | null = null;

function forcedAds() {
  try {
    return localStorage.getItem(FORCED_KEY) === "1";
  } catch {
    return false;
  }
}

/** A visitor who keeps browsing after the free-download limit gets ads. */
export function enableForcedAds() {
  try {
    localStorage.setItem(FORCED_KEY, "1");
  } catch {
    // Private mode can block storage; ads stay governed by the server mode.
  }
}

function adsAllowedHere(force = false) {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname;
  if (path.startsWith("/dashboard") || path.startsWith("/admin") || path.startsWith("/shop")) return false;
  if (/(^|;\s*)fm_sub=1(;|$)/.test(document.cookie)) return false;
  if (force || forcedAds()) return true;
  try {
    return localStorage.getItem("mabuku.cookies.v1") !== "essential";
  } catch {
    return true;
  }
}

function adsModeByServer(): Promise<AdsMode> {
  if (!adsModeCache) {
    adsModeCache = fetch("/api/ads/config", { credentials: "include", cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((config: { enabled?: boolean; mode?: string } | null) => {
        if (!config) return "few" as const;
        if (config.enabled === false || config.mode === "none") return "none" as const;
        return config.mode === "many" ? ("many" as const) : ("few" as const);
      })
      .catch(() => "few" as const);
  }
  return adsModeCache;
}

/** Shows the sponsored moment used on Save, Share and Download. Resolves immediately when ads are off. */
export async function showAdMoment(force = false): Promise<void> {
  if (!adsAllowedHere(force)) return;
  if ((await adsModeByServer()) === "none") return;
  return new Promise((resolve) => {
    if (!presentMoment) {
      resolve();
      return;
    }
    presentMoment({ id: ++sequence, resolve });
  });
}

export function AdMomentHost() {
  const { user } = useAuth();
  const [moment, setMoment] = useState<Moment | null>(null);
  const [countdown, setCountdown] = useState(0);
  const activeRef = useRef(false);
  const momentRef = useRef<Moment | null>(null);

  useEffect(() => {
    presentMoment = (next) => {
      if (activeRef.current) {
        next.resolve();
        return;
      }
      activeRef.current = true;
      momentRef.current = next;
      setMoment(next);
      setCountdown(HOLD_SECONDS);
    };
    return () => {
      presentMoment = null;
      activeRef.current = false;
      momentRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!moment) return;
    const timer = window.setInterval(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [moment]);

  if (!moment) return null;

  const dismiss = () => {
    const current = momentRef.current;
    activeRef.current = false;
    momentRef.current = null;
    setMoment(null);
    current?.resolve();
  };

  const planHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="presentation">
      <div className="modal-card w-full max-w-md" role="dialog" aria-modal="true" aria-labelledby="ad-moment-title">
        <p className="eyebrow">Sponsored moment</p>
        <h2 id="ad-moment-title" className="mt-2 font-display text-2xl font-semibold text-ink">Free reading stays free because of sponsors.</h2>
        <p className="mt-3 text-sm leading-6 text-muted">Find Mabuku keeps every textbook and past paper free to read. Mabuku Plus removes every ad and gives unlimited downloads for MK 5,000 a month.</p>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-paper px-3 py-2.5 text-xs font-semibold text-muted">
          <BadgeCheck size={15} className="shrink-0 text-green" /> Mabuku Plus — unlimited downloads, no ads, any device.
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button onClick={dismiss} disabled={countdown > 0} className="bg-green text-white hover:bg-green/90">
            {countdown > 0 ? <><Loader2 size={15} className="animate-spin" /> Continue in {countdown}s</> : "Continue"}
          </Button>
          <Button asChild variant="outline" onClick={dismiss}>
            <Link href={planHref}>See Mabuku Plus</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
