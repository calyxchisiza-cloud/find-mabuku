import { useEffect, useState } from "react";
import { Bell, BellOff, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PROMO_FIRST_DELAY_MS, PROMO_INTERVAL_MS, PROMO_MESSAGES, type PromoMessage } from "@/lib/promoMessages";

const CHOICE_KEY = "mabuku.promo.v1";
const LAST_KEY = "mabuku.promo.lastAt";
const INDEX_KEY = "mabuku.promo.nextIndex";
const COOKIE_KEY = "mabuku.cookies.v1";

type Choice = "on" | "off";

function readChoice(): Choice | null {
  try {
    const value = localStorage.getItem(CHOICE_KEY);
    return value === "on" || value === "off" ? value : null;
  } catch {
    return null;
  }
}

function writeChoice(choice: Choice) {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // Private mode can block storage; in-session behaviour still applies.
  }
}

function cookiesSettled() {
  try {
    const value = localStorage.getItem(COOKIE_KEY);
    return value === "all" || value === "essential";
  } catch {
    return true;
  }
}

function quietPath(pathname: string) {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/admin") || pathname.startsWith("/signin");
}

function nextMessage(): PromoMessage {
  let index = 0;
  try {
    index = Number(localStorage.getItem(INDEX_KEY) || "0") || 0;
  } catch {
    index = 0;
  }
  const message = PROMO_MESSAGES[((index % PROMO_MESSAGES.length) + PROMO_MESSAGES.length) % PROMO_MESSAGES.length];
  try {
    localStorage.setItem(INDEX_KEY, String(index + 1));
    localStorage.setItem(LAST_KEY, String(Date.now()));
  } catch {
    // ignore
  }
  return message;
}

function lastShownAt() {
  try {
    return Number(localStorage.getItem(LAST_KEY) || "0") || 0;
  } catch {
    return 0;
  }
}

async function ensureBrowserPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported" as const;
  if (Notification.permission === "granted") return "granted" as const;
  if (Notification.permission === "denied") return "denied" as const;
  try {
    return (await Notification.requestPermission()) as NotificationPermission;
  } catch {
    return "denied" as const;
  }
}

function showSystemNotification(message: PromoMessage) {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    // `renotify` is supported by Chromium but missing from TypeScript's DOM types.
    const options: NotificationOptions & { renotify?: boolean } = {
      body: message.body,
      icon: "/brand/find-mabuku-mark.png",
      tag: `mabuku-promo-${message.id}`,
      renotify: true,
    };
    const note = new Notification(message.title, options);
    note.onclick = () => {
      window.focus();
      window.location.assign(message.href);
      note.close();
    };
  } catch {
    // Some browsers block constructed notifications outside a service worker.
  }
}

function showPromoToast(message: PromoMessage) {
  toast.custom(
    (id) => (
      <div className="flex w-[min(92vw,380px)] items-start gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-[0_18px_50px_rgba(23,32,29,.18)]">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-green/10 text-green">
          <Bell size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-semibold text-ink">{message.title}</p>
          <p className="mt-1 text-xs leading-5 text-muted">{message.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href={message.href}
              className="inline-flex h-8 items-center rounded-lg bg-green px-3 text-xs font-bold text-white hover:bg-ink"
              onClick={() => toast.dismiss(id)}
            >
              {message.cta}
            </Link>
            <button type="button" className="text-[11px] font-semibold text-muted hover:text-ink" onClick={() => toast.dismiss(id)}>
              Later
            </button>
          </div>
        </div>
        <button type="button" className="rounded-md p-1 text-muted hover:text-ink" aria-label="Dismiss" onClick={() => toast.dismiss(id)}>
          <X size={14} />
        </button>
      </div>
    ),
    { duration: 14_000, id: `promo-${message.id}` },
  );
  showSystemNotification(message);
}

function maybeShowPromo(force = false) {
  if (readChoice() !== "on") return false;
  if (typeof window !== "undefined" && quietPath(window.location.pathname)) return false;
  const elapsed = Date.now() - lastShownAt();
  if (!force && lastShownAt() > 0 && elapsed < PROMO_INTERVAL_MS) return false;
  showPromoToast(nextMessage());
  return true;
}

export function PromoNudges() {
  const [pathname] = useLocation();
  const [askOpen, setAskOpen] = useState(false);

  useEffect(() => {
    const reopen = () => setAskOpen(true);
    window.addEventListener("mabuku:promo-settings", reopen);
    return () => window.removeEventListener("mabuku:promo-settings", reopen);
  }, []);

  // Opt-in card: wait until cookie choice is settled so banners do not stack.
  useEffect(() => {
    if (quietPath(pathname)) {
      setAskOpen(false);
      return;
    }
    if (readChoice()) return;

    let cancelled = false;
    const tryOpen = () => {
      if (cancelled || readChoice()) return;
      if (!cookiesSettled()) return;
      setAskOpen(true);
    };

    tryOpen();
    const wait = window.setInterval(tryOpen, 1500);
    const fallback = window.setTimeout(() => {
      if (!cancelled && !readChoice()) setAskOpen(true);
    }, 8_000);

    return () => {
      cancelled = true;
      window.clearInterval(wait);
      window.clearTimeout(fallback);
    };
  }, [pathname]);

  // Scheduler for opted-in visitors (guests and signed-in).
  useEffect(() => {
    if (quietPath(pathname)) return;
    if (readChoice() !== "on") return;

    const first = window.setTimeout(() => {
      maybeShowPromo(lastShownAt() === 0);
    }, lastShownAt() === 0 ? PROMO_FIRST_DELAY_MS : 2_000);

    const tick = window.setInterval(() => {
      maybeShowPromo(false);
    }, 60_000);

    const onFocus = () => maybeShowPromo(false);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [pathname]);

  const enable = async () => {
    writeChoice("on");
    setAskOpen(false);
    await ensureBrowserPermission();
    window.setTimeout(() => maybeShowPromo(true), 1_200);
  };

  const disable = () => {
    writeChoice("off");
    setAskOpen(false);
    toast.message("Library tips are off", { description: "You can turn them back on from Notifications in the footer." });
  };

  if (!askOpen) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-[68] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-w-md" role="dialog" aria-live="polite" aria-label="Library tips">
      <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_20px_60px_rgba(23,32,29,.18)]">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Bell size={17} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-ink">Get library tips on this device</p>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Occasional friendly reminders — new books, Mabuku Plus, and ways to keep Find Mabuku free. No account needed. About every six hours while you browse.
            </p>
          </div>
          <button type="button" onClick={disable} className="rounded-md p-1 text-muted transition hover:text-ink" aria-label="Not now">
            <X size={15} />
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button className="h-10 flex-1 bg-green text-white hover:bg-green/90" onClick={() => void enable()}>
            <Bell size={15} /> Turn on tips
          </Button>
          <Button variant="outline" className="h-10 flex-1" onClick={disable}>
            <BellOff size={15} /> Not now
          </Button>
        </div>
      </div>
    </div>
  );
}
