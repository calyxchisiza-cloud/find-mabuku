import type { LucideIcon } from "lucide-react";
import { ArrowLeft, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";

export type ShellNavItem = { id: string; label: string; icon: LucideIcon; badge?: number };

export function DashboardShell({
  role,
  nav,
  active,
  onNavigate,
  user,
  onSignOut,
  children,
}: {
  role: "user" | "admin";
  nav: ShellNavItem[];
  active: string;
  onNavigate: (id: string) => void;
  user: { name?: string | null; email?: string | null; avatarUrl?: string | null };
  onSignOut: () => void;
  children: ReactNode;
}) {
  const initial = (user.name ?? user.email ?? "M").slice(0, 1).toUpperCase();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link href="/" className="app-brand">
          <img src="/brand/find-mabuku-logo-light.png" alt="Find Mabuku" />
        </Link>
        <span className="app-role-chip">{role === "admin" ? "Admin console" : "Learner workspace"}</span>
        <nav className="app-nav" aria-label="Dashboard sections">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" onClick={() => onNavigate(item.id)} className={`app-nav-item ${active === item.id ? "active" : ""}`} aria-current={active === item.id ? "page" : undefined}>
                <Icon size={17} />
                <span>{item.label}</span>
                {item.badge ? <span className="app-nav-badge">{item.badge}</span> : null}
              </button>
            );
          })}
        </nav>
        <div className="app-sidebar-foot">
          <div className="app-user">
            <span className="app-avatar overflow-hidden">{user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initial}</span>
            <div className="min-w-0">
              <p className="truncate">{user.name ?? (role === "admin" ? "Administrator" : "Learner")}</p>
              <span className="truncate">{user.email ?? "Signed in"}</span>
            </div>
          </div>
          <Link href="/library" className="app-side-link"><ArrowLeft size={14} /> Back to the site</Link>
          <button type="button" onClick={onSignOut} className="app-side-link"><LogOut size={14} /> Sign out</button>
        </div>
      </aside>

      <div className="app-main">
        <div className="app-mobile-nav">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" onClick={() => onNavigate(item.id)} className={`app-mobile-link ${active === item.id ? "active" : ""}`}>
                <Icon size={15} /> {item.label}
                {item.badge ? <span className="app-nav-badge">{item.badge}</span> : null}
              </button>
            );
          })}
        </div>
        {children}
      </div>
    </div>
  );
}

export function AppPageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="app-topbar">
      <div>
        <p className="app-eyebrow">{eyebrow}</p>
        <h1 className="app-page-title">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
