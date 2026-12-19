import { Mail, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { categories } from "@/components/library/catalog";

export function SiteFooter() {
  const { user } = useAuth();
  const workspaceHref = user?.role === "admin" ? "/admin" : "/dashboard";
  const adFree = typeof document !== "undefined" && /(^|;\s*)fm_sub=1(;|$)/.test(document.cookie);
  const subscribeHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="grid gap-10 pb-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <img src="/brand/find-mabuku-logo-light.png" alt="Find Mabuku — Read. Learn. Succeed." className="brand-logo-light" />
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/60">A careful, free learning library for students, teachers and lifelong learners across Malawi.</p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.12em] text-white/50"><ShieldCheck size={13} /> Rights-reviewed files only</p>
          </div>
          <div>
            <p className="footer-heading">Library</p>
            <div className="mt-4 space-y-2.5">
              {categories.map((item) => (
                <Link key={item.id} href={item.id === "all" ? "/library" : `/library?category=${item.id}`} className="footer-link">{item.label}</Link>
              ))}
            </div>
          </div>
          <div>
            <p className="footer-heading">Study</p>
            <div className="mt-4 space-y-2.5">
              <a href="/msce-past-papers" className="footer-link">MSCE past papers</a>
              <a href="/jce-past-papers" className="footer-link">JCE past papers</a>
              <a href="/maneb-past-papers" className="footer-link">MANEB past papers</a>
              <Link href="/publishers" className="footer-link">Publishers</Link>
              <Link href="/about" className="footer-link">About Find Mabuku</Link>
              <Link href="/support" className="footer-link">Support / donate</Link>
              <Link href="/ai-lab" className="footer-link">AI study lab</Link>
              <Link href="/how-it-works" className="footer-link">How it works</Link>
              <Link href="/developers" className="footer-link">Developers &amp; API</Link>
              <Link href="/#plans" className="footer-link">Plans &amp; pricing</Link>
              {!adFree && user?.role !== "admin" ? <Link href={subscribeHref} className="footer-link">Remove ads — Mabuku Plus</Link> : null}
              {user ? <Link href="/account" className="footer-link">Your account</Link> : null}
              {user ? <Link href={workspaceHref} className="footer-link">{user.role === "admin" ? "Admin console" : "Your dashboard"}</Link> : <Link href="/signin" className="footer-link">Sign in</Link>}
            </div>
          </div>
          <div>
            <p className="footer-heading">Contribute</p>
            <div className="mt-4 space-y-2.5">
              <Link href="/how-it-works#share" className="footer-link">Share material</Link>
              <Link href="/support" className="footer-link">Buy us a coffee</Link>
              <Link href="/how-it-works#rights" className="footer-link">Rights & licensing</Link>
              <Link href="/how-it-works#faq" className="footer-link">Common questions</Link>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} Find Mabuku. Free for every learner.{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-white/70">Terms</Link>{" "}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-white/70">Privacy</Link>{" "}
            <button type="button" onClick={() => window.dispatchEvent(new Event("mabuku:cookie-settings"))} className="underline underline-offset-4 hover:text-white/70">Cookies</button>{" "}
            <button type="button" onClick={() => window.dispatchEvent(new Event("mabuku:promo-settings"))} className="underline underline-offset-4 hover:text-white/70">Notifications</button>
          </p>
          <p className="inline-flex items-center gap-2"><Mail size={13} /> Study smart · keep going</p>
        </div>
        <p className="mt-4 text-center text-[11px] font-semibold uppercase tracking-[.14em] text-white/55">Developed by Data Factory Tech Hub and Calyx Chisiza</p>
      </div>
    </footer>
  );
}
