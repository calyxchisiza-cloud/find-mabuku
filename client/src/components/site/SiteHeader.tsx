import { useEffect, useState } from "react";
import { BadgeCheck, ChevronDown, Code2, LayoutDashboard, LogIn, Menu, Plus, Search, Sparkles, Wallet, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { categories, formSections } from "@/components/library/catalog";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";

const mobileNav = [
  { href: "/", label: "Home" },
  { href: "/programmes", label: "Programmes" },
  { href: "/library", label: "Browse library" },
  { href: "/publishers", label: "Publishers" },
  { href: "/ai-lab", label: "AI study lab", icon: Sparkles },
  { href: "/about", label: "About" },
  { href: "/developers", label: "Developers", icon: Code2 },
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
  const [mega, setMega] = useState<"library" | "developers" | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    setMega(null);
    setSearchOpen(false);
  }, [location]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMega(null);
        setSearchOpen(false);
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    setSearchOpen(false);
  };

  const isActive = (href: string) => location === href || (href !== "/" && location.startsWith(`${href}/`));
  const workspaceHref = user?.role === "admin" ? "/admin" : "/dashboard";
  const workspaceLabel = user?.role === "admin" ? "Admin console" : "Dashboard";
  const adFree = typeof document !== "undefined" && /(^|;\s*)fm_sub=1(;|$)/.test(document.cookie);
  const subscribeHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;
  const showAdFreeOffer = !adFree && user?.role !== "admin" && !location.startsWith("/signin");
  const toggleMega = (name: "library" | "developers") => setMega((current) => (current === name ? null : name));

  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""}`} onMouseLeave={() => setMega(null)}>
      <div className="container">
        <div className="header-inner">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Find Mabuku home">
            <img src="/brand/find-mabuku-logo.png" alt="Find Mabuku — Read. Learn. Succeed." className="brand-logo" />
          </Link>

          <nav className="nav-pill" aria-label="Primary">
            <Link href="/programmes" className={`nav-item ${isActive("/programmes") ? "active" : ""}`}>Programmes</Link>
            <button
              type="button"
              className={`nav-item ${isActive("/library") || mega === "library" ? "active" : ""}`}
              aria-expanded={mega === "library"}
              aria-haspopup="true"
              onMouseEnter={() => setMega("library")}
              onFocus={() => setMega("library")}
              onClick={() => toggleMega("library")}
            >
              Browse library <ChevronDown size={14} />
            </button>
            <Link href="/publishers" className={`nav-item ${isActive("/publishers") ? "active" : ""}`}>Publishers</Link>
            <Link href="/about" className={`nav-item ${isActive("/about") ? "active" : ""}`}>About</Link>
            <button
              type="button"
              className={`nav-item ${isActive("/developers") || mega === "developers" ? "active" : ""}`}
              aria-expanded={mega === "developers"}
              aria-haspopup="true"
              onMouseEnter={() => setMega("developers")}
              onFocus={() => setMega("developers")}
              onClick={() => toggleMega("developers")}
            >
              Developers <ChevronDown size={14} />
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {showAdFreeOffer && (
              <Link href={subscribeHref} className="adfree-pill" title="Subscribe to remove ads">
                <BadgeCheck size={15} /> Remove ads
              </Link>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSearchOpen((value) => !value)}
              aria-label="Search the library"
              aria-expanded={searchOpen}
              title="Search the library"
            >
              <Search size={16} />
            </button>
            {user ? (
              <>
                <Link href={workspaceHref} className="nav-cta nav-cta-outline hidden sm:inline-flex" aria-label={workspaceLabel}>
                  <LayoutDashboard size={15} /> <span className="hidden xl:inline">{workspaceLabel}</span>
                </Link>
                <Link href={user.role === "admin" ? "/admin" : "/account"} className={`nav-avatar overflow-hidden ${isActive("/account") || isActive("/admin") ? "active" : ""}`} aria-label="Your account" title="Your account">
                  {"avatarUrl" in user && user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : (user.name ?? "M").slice(0, 1).toUpperCase()}
                </Link>
              </>
            ) : (
              <>
                <button type="button" className="nav-cta nav-cta-outline hidden sm:inline-flex" onClick={signIn}>
                  <LogIn size={15} /> Sign in
                </button>
                <Link href="/signin?type=signup" className="nav-cta nav-cta-solid hidden sm:inline-flex">Get started</Link>
              </>
            )}
            <button type="button" className="nav-burger lg:hidden" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {mega === "library" && (
        <div className="mega-panel" onMouseEnter={() => setMega("library")}>
          <div className="container grid gap-8 py-8 lg:grid-cols-[1.15fr_1.2fr_1fr_1fr]">
            <div>
              <p className="mega-eyebrow">The library</p>
              <p className="mt-2 font-display text-lg font-semibold text-ink">Everything you need to study</p>
              <p className="mt-1 text-xs leading-5 text-muted">Past papers, textbooks, revision guides and syllabi for Form 1–4 and every college and university programme.</p>
              <Link href="/library" className="mt-3 inline-flex text-xs font-semibold text-green">Browse everything →</Link>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/ai-lab" className="count-chip"><Sparkles size={13} className="text-green" /> AI study lab</Link>
                <Link href="/how-it-works" className="count-chip">How it works</Link>
                <Link href="/#plans" className="count-chip">Plans &amp; pricing</Link>
              </div>
            </div>
            <div>
              <p className="mega-eyebrow">By resource</p>
              <div className="mt-1">
                {categories.map((item) => (
                  <Link key={item.id} href={item.id === "all" ? "/library" : `/library?category=${item.id}`} className="mega-link">
                    <strong>{item.label}</strong>
                    <span>{item.blurb}</span>
                  </Link>
                ))}
              </div>
            </div>
            <div>
              <p className="mega-eyebrow">Secondary school</p>
              <div className="mt-1">
                {formSections.map((section) => (
                  <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} className="mega-link">
                    <strong>{section.label}</strong>
                    <span>{section.blurb}</span>
                  </Link>
                ))}
                <Link href="/library?level=secondary" className="mega-link">
                  <strong>All secondary forms</strong>
                  <span>Textbooks, guides and papers together.</span>
                </Link>
                <Link href="/library?level=primary" className="mega-link">
                  <strong>Primary school</strong>
                  <span>Standard 1–8 books and PSLCE preparation.</span>
                </Link>
              </div>
            </div>
            <div>
              <p className="mega-eyebrow">College &amp; university</p>
              <div className="mt-1">
                <Link href="/programmes" className="mega-link">
                  <strong>All programmes</strong>
                  <span>Books grouped by the course you study.</span>
                </Link>
                <Link href="/library?level=tertiary" className="mega-link">
                  <strong>College &amp; university books</strong>
                  <span>Certificate, diploma and degree reading.</span>
                </Link>
                <Link href="/library?price=free" className="mega-link">
                  <strong>Free books</strong>
                  <span>Read and download without a limit.</span>
                </Link>
                <Link href="/library?price=sale" className="mega-link">
                  <strong>Books for sale</strong>
                  <span>Listed by teachers, students and schools.</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {mega === "developers" && (
        <div className="mega-panel" onMouseEnter={() => setMega("developers")}>
          <div className="container grid gap-8 py-8 lg:grid-cols-[1.15fr_1.2fr_1fr]">
            <div>
              <p className="mega-eyebrow">Developers</p>
              <p className="mt-2 font-display text-lg font-semibold text-ink">Build on the Find Mabuku catalogue</p>
              <p className="mt-1 text-xs leading-5 text-muted">A public API, SDKs and signed webhooks for schools, libraries and study apps.</p>
              <Link href="/developers" className="mt-3 inline-flex text-xs font-semibold text-green">Open the developer hub →</Link>
            </div>
            <div>
              <p className="mega-eyebrow">Documentation</p>
              <div className="mt-1">
                {developerLinks.map((item) => (
                  <Link key={item.href} href={item.href} className="mega-link">
                    <strong>{item.label}</strong>
                    <span>{item.copy}</span>
                  </Link>
                ))}
              </div>
            </div>
            <div>
              <p className="mega-eyebrow">Quick links</p>
              <div className="mt-1">
                <Link href="/developers#explorer" className="mega-link">
                  <strong>API explorer</strong>
                  <span>Call the API from your browser.</span>
                </Link>
                <a href="/openapi.json" download className="mega-link">
                  <strong>OpenAPI 3.1 spec</strong>
                  <span>Generate a client in any language.</span>
                </a>
                <a href="/sdk/find-mabuku.js" download className="mega-link">
                  <strong>JavaScript SDK</strong>
                  <span>Dependency-free get, catalog and upload.</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {searchOpen && (
        <div className="search-panel">
          <div className="container py-4">
            <form onSubmit={submitSearch} className="search-wrap" role="search">
              <Search size={17} className="text-muted" />
              <input
                autoFocus
                aria-label="Search the library"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by title, subject, programme or form…"
              />
              <Button type="submit" size="sm" className="shrink-0 bg-green text-white hover:bg-green/90">Search</Button>
              <button type="button" className="icon-btn shrink-0" onClick={() => setSearchOpen(false)} aria-label="Close search"><X size={15} /></button>
            </form>
          </div>
        </div>
      )}

      {open && (
        <div className="mobile-menu lg:hidden">
          <div className="container space-y-1 py-4">
            <form onSubmit={submitSearch} className="search-wrap mb-3" role="search">
              <Search size={17} className="text-muted" />
              <input aria-label="Search the library" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, subject or form..." />
            </form>
            {mobileNav.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`mobile-link ${isActive(item.href) && item.href !== "/" ? "active" : ""}`}>
                  {Icon ? <Icon size={17} /> : null}
                  {item.label}
                </Link>
              );
            })}
            {showAdFreeOffer && (
              <Link href={subscribeHref} onClick={() => setOpen(false)} className="mobile-link">
                <BadgeCheck size={17} /> Remove ads · subscribe
              </Link>
            )}
            {user && (
              <Link href="/account" onClick={() => setOpen(false)} className={`mobile-link ${isActive("/account") ? "active" : ""}`}>
                <Wallet size={17} /> My account
              </Link>
            )}
            {user && (
              <Link href={workspaceHref} onClick={() => setOpen(false)} className={`mobile-link ${isActive(workspaceHref) ? "active" : ""}`}>
                <LayoutDashboard size={17} /> {workspaceLabel}
              </Link>
            )}
            <button type="button" onClick={() => { setOpen(false); setShowSubmit(true); }} className="mobile-link w-full text-left">
              <Plus size={17} /> Add a book
            </button>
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
              {user ? (
                <>
                  <Button asChild className="h-11 bg-green text-white hover:bg-green/90"><Link href={workspaceHref} onClick={() => setOpen(false)}>{workspaceLabel}</Link></Button>
                  <Button asChild variant="outline" className="h-11"><Link href="/account" onClick={() => setOpen(false)}>My account</Link></Button>
                </>
              ) : (
                <>
                  <Button variant="outline" className="h-11" onClick={signIn}><LogIn size={15} /> Sign in</Button>
                  <Button asChild className="h-11 bg-green text-white hover:bg-green/90"><Link href="/signin?type=signup" onClick={() => setOpen(false)}>Get started</Link></Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showSubmit && <SubmitBookModal onClose={() => setShowSubmit(false)} />}
    </header>
  );
}
