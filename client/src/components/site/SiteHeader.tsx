import { useState } from "react";
import { BadgeCheck, ChevronDown, Code2, LayoutDashboard, LogIn, Menu, Plus, Search, Sparkles, Wallet, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { categories, formSections } from "@/components/library/catalog";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";

const navItems = [
  { href: "/library", label: "Browse library" },
  { href: "/programmes", label: "Programmes" },
  { href: "/shop", label: "Book shop" },
  { href: "/ai-lab", label: "AI study lab" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/developers", label: "Developers" },
];

const developerLinks = [
  { href: "/developers", label: "Overview", copy: "What the package includes and how to start." },
  { href: "/developers#api", label: "API reference", copy: "Six endpoints, filters, files and uploads." },
  { href: "/developers#explorer", label: "API explorer", copy: "Try a call from your browser with your key." },
  { href: "/developers#sdks", label: "SDKs & libraries", copy: "Node, PHP and Python helpers, plus OpenAPI." },
  { href: "/developers#webhooks", label: "Webhooks", copy: "Signed events with automatic retries." },
];

export function SiteHeader() {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [showSubmit, setShowSubmit] = useState(false);
  const [query, setQuery] = useState("");

  const signIn = () => {
    setOpen(false);
    const returnTo = location + (typeof window === "undefined" ? "" : window.location.search);
    setLocation(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
  };

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    setLocation(value ? `/library?q=${encodeURIComponent(value)}` : "/library");
    setOpen(false);
  };

  const isActive = (href: string) => location === href || (href !== "/" && location.startsWith(`${href}/`));
  const workspaceHref = user?.role === "admin" ? "/admin" : "/dashboard";
  const workspaceLabel = user?.role === "admin" ? "Admin console" : "Dashboard";
  const adFree = typeof document !== "undefined" && /(^|;\s*)fm_sub=1(;|$)/.test(document.cookie);
  const subscribeHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;
  const showAdFreeOffer = !adFree && user?.role !== "admin" && !location.startsWith("/signin");

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-inner">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Find Mabuku home">
            <img src="/brand/find-mabuku-logo.png" alt="Find Mabuku — Read. Learn. Succeed." className="brand-logo" />
          </Link>

          <nav className="hidden items-center justify-center gap-4 lg:flex xl:gap-6" aria-label="Primary">
            <Link href="/" className={`nav-item ${location === "/" ? "active" : ""}`}>Home</Link>
            <Link href="/programmes" className={`nav-item ${isActive("/programmes") ? "active" : ""}`}>Programmes</Link>
            <div className="nav-dropdown group">
              <Link href="/library" className={`nav-item ${isActive("/library") ? "active" : ""}`}>
                Browse library <ChevronDown size={13} className="transition group-hover:rotate-180" />
              </Link>
              <div className="nav-menu">
                <Link href="/programmes" className="nav-menu-item">
                  <span className="font-semibold text-ink">Programmes &amp; courses</span>
                  <span className="text-xs text-muted">Books grouped by the course you study.</span>
                </Link>
                {categories.map((item) => (
                  <Link key={item.id} href={item.id === "all" ? "/library" : `/library?category=${item.id}`} className="nav-menu-item">
                    <span className="font-semibold text-ink">{item.label}</span>
                    <span className="text-xs text-muted">{item.blurb}</span>
                  </Link>
                ))}
                <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[.16em] text-muted">By form</p>
                <div className="grid grid-cols-2 gap-0.5">
                  {formSections.map((section) => (
                    <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} className="rounded-lg px-3 py-2 text-xs font-semibold text-muted transition hover:bg-cream hover:text-ink">
                      {section.label} <span className="font-normal text-muted/70">· {section.blurb}</span>
                    </Link>
                  ))}
                </div>
                <div className="mt-1 border-t border-border/70 pt-1">
                  <Link href="/how-it-works" className="nav-menu-item">
                    <span className="font-semibold text-ink">How Find Mabuku works</span>
                    <span className="text-xs text-muted">Rights review, free reading, sharing and AI policy.</span>
                  </Link>
                </div>
              </div>
            </div>
            <Link href="/shop" className={`nav-item ${isActive("/shop") ? "active" : ""}`}>Book shop</Link>
            <Link href="/ai-lab" className={`nav-item ${isActive("/ai-lab") ? "active" : ""}`}>AI study lab</Link>
            <div className="nav-dropdown group">
              <Link href="/developers" className={`nav-item ${isActive("/developers") ? "active" : ""}`}>
                Developers <ChevronDown size={13} className="transition group-hover:rotate-180" />
              </Link>
              <div className="nav-menu right-0 left-auto">
                {developerLinks.map((item) => (
                  <Link key={item.href} href={item.href} className="nav-menu-item">
                    <span className="flex items-center gap-1.5 font-semibold text-ink">{item.label}{item.href.includes("#") && <Code2 size={12} className="text-green" />}</span>
                    <span className="text-xs text-muted">{item.copy}</span>
                  </Link>
                ))}
              </div>
            </div>
            {user && (
              <Link href={workspaceHref} className={`nav-item ${isActive(workspaceHref) ? "active" : ""}`} aria-label={workspaceLabel} title={workspaceLabel}>
                <LayoutDashboard size={14} /> <span className="hidden xl:inline">{workspaceLabel}</span>
              </Link>
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {showAdFreeOffer && (
              <Link href={subscribeHref} className="adfree-pill" title="Subscribe to remove ads" aria-label="Subscribe to remove ads">
                <BadgeCheck size={14} /> <span className="hidden xl:inline">Remove ads</span>
              </Link>
            )}
            <form onSubmit={submitSearch} className="nav-search" role="search">
              <Search size={14} className="shrink-0" />
              <input aria-label="Search the library" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search books..." />
            </form>
            <button type="button" className="icon-btn" onClick={() => setShowSubmit(true)} aria-label="Add a book" title="Add a book">
              <Plus size={16} />
            </button>
            {user ? (
              <Link href="/account" className={`nav-avatar ${isActive("/account") ? "active" : ""}`} aria-label="Your account" title="Your account">
                {(user.name ?? "M").slice(0, 1).toUpperCase()}
              </Link>
            ) : (
              <button type="button" className="icon-btn" onClick={signIn} aria-label="Sign in" title="Sign in">
                <LogIn size={16} />
              </button>
            )}
            <button type="button" className="nav-burger lg:hidden" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="mobile-menu lg:hidden">
          <div className="container space-y-1 py-4">
            <form onSubmit={submitSearch} className="search-wrap mb-3" role="search">
              <Search size={17} className="text-muted" />
              <input aria-label="Search the library" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, subject or form..." />
            </form>
            <Link href="/" onClick={() => setOpen(false)} className={`mobile-link ${location === "/" ? "active" : ""}`}>Home</Link>
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`mobile-link ${isActive(item.href) ? "active" : ""}`}>
                {item.href === "/ai-lab" ? <Sparkles size={16} /> : item.href === "/developers" ? <Code2 size={16} /> : null}
                {item.label}
              </Link>
            ))}
            {showAdFreeOffer && (
              <Link href={subscribeHref} onClick={() => setOpen(false)} className="mobile-link">
                <BadgeCheck size={16} /> Remove ads · subscribe
              </Link>
            )}
            {user && (
              <Link href="/account" onClick={() => setOpen(false)} className={`mobile-link ${isActive("/account") ? "active" : ""}`}>
                <Wallet size={16} /> My account
              </Link>
            )}
            {user && (
              <Link href={workspaceHref} onClick={() => setOpen(false)} className={`mobile-link ${isActive(workspaceHref) ? "active" : ""}`}>
                <LayoutDashboard size={16} /> {workspaceLabel}
              </Link>
            )}
            <div className="!mt-4 border-t border-border pt-3">
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[.2em] text-muted">Categories</p>
              <div className="grid grid-cols-2 gap-1">
                {categories.map((item) => (
                  <Link key={item.id} href={item.id === "all" ? "/library" : `/library?category=${item.id}`} onClick={() => setOpen(false)} className="mobile-chip">
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
            <div className="!mt-4 border-t border-border pt-3">
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[.2em] text-muted">Forms</p>
              <div className="grid grid-cols-2 gap-1">
                {formSections.map((section) => (
                  <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} onClick={() => setOpen(false)} className="mobile-chip">
                    {section.label}
                  </Link>
                ))}
              </div>
            </div>
            <div className="!mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
              <Button size="sm" className="bg-green text-white hover:bg-green/90" onClick={() => { setOpen(false); setShowSubmit(true); }}><Plus size={15} /> Add a book</Button>
              {user ? <Button asChild size="sm" variant="outline"><Link href={workspaceHref} onClick={() => setOpen(false)}>{workspaceLabel}</Link></Button> : <Button size="sm" variant="outline" onClick={signIn}><LogIn size={15} /> Sign in</Button>}
            </div>
          </div>
        </div>
      )}

      {showSubmit && <SubmitBookModal onClose={() => setShowSubmit(false)} />}
    </header>
  );
}
