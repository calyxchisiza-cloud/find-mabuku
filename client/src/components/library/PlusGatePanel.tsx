import { BadgeCheck, BookLock } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

const COPY = [
  {
    title: "This is a Mabuku Plus book",
    body: "Excel and Succeed, Arise and other premium titles unlock with Mabuku Plus. Subscribe, then search for this book in the library.",
  },
  {
    title: "Subscribe to unlock this title",
    body: "Someone shared a premium book with you. Reading stays free for the open shelf — this one is part of Mabuku Plus.",
  },
  {
    title: "Premium shelf — Plus members only",
    body: "Get Mabuku Plus for downloads, no ads, and access to series like Excel and Succeed and Arise when you search for them.",
  },
] as const;

export function PlusGatePanel({
  title,
  planHref,
  signInHref,
  signedIn,
  priceMwk = 5000,
}: {
  title?: string | null;
  planHref: string;
  signInHref: string;
  signedIn: boolean;
  priceMwk?: number;
}) {
  const copy = COPY[Math.abs((title ?? "plus").split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0)) % COPY.length];

  return (
    <div className="mx-auto max-w-lg rounded-[28px] border border-ink/10 bg-white p-7 text-center shadow-[0_18px_50px_rgba(23,32,29,.08)] sm:p-10">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green">
        <BookLock size={26} />
      </span>
      <p className="mt-5 text-[10px] font-bold uppercase tracking-[.22em] text-muted">Mabuku Plus</p>
      <h1 className="mt-3 font-display text-2xl font-semibold text-ink sm:text-3xl">{copy.title}</h1>
      {title ? <p className="mt-3 text-sm font-semibold text-ink/80">“{title}”</p> : null}
      <p className="mt-3 text-sm leading-7 text-muted">{copy.body}</p>
      <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-mint/60 px-3 py-1.5 text-xs font-semibold text-green">
        <BadgeCheck size={14} /> From MK {priceMwk.toLocaleString("en-US")} / 30 days · code MABUKU20 for 20% off
      </p>
      <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button asChild className="h-11 rounded-xl bg-green px-6 text-white hover:bg-ink">
          <Link href={planHref}>{signedIn ? "Get Mabuku Plus" : "Sign in and subscribe"}</Link>
        </Button>
        {!signedIn ? (
          <Button asChild variant="outline" className="h-11 rounded-xl">
            <Link href={signInHref}>I already have an account</Link>
          </Button>
        ) : (
          <Button asChild variant="outline" className="h-11 rounded-xl">
            <Link href="/library">Back to the library</Link>
          </Button>
        )}
      </div>
      <p className="mt-5 text-xs leading-5 text-muted">After you subscribe, search for the book title in the library to open it.</p>
    </div>
  );
}
