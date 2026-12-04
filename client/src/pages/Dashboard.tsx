import { useMemo, useState } from "react";
import { Bookmark, BookOpen, CheckCircle2, Clock3, FileText, LayoutDashboard, Loader2, LogIn, LogOut, Plus, ShieldCheck, Upload, UploadCloud, User, XCircle } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { BookCard } from "@/components/library/BookCard";
import { paperToItem, resourceToItem } from "@/components/library/catalog";
import { ReaderModal } from "@/components/library/ReaderModal";
import { ShareDialog } from "@/components/library/ShareDialog";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SubmitPaperModal } from "@/components/library/SubmitPaperModal";
import { useBookActions } from "@/components/library/useBookActions";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

type Tab = "saved" | "uploads" | "account";

const tabs: { id: Tab; label: string; icon: typeof Bookmark }[] = [
  { id: "saved", label: "Saved library", icon: Bookmark },
  { id: "uploads", label: "My uploads", icon: UploadCloud },
  { id: "account", label: "Account", icon: User },
];

const statusStyles: Record<string, string> = {
  pending: "bg-yellow/20 text-[#8b641c]",
  approved: "bg-green/10 text-green",
  published: "bg-green/10 text-green",
  rejected: "bg-red-50 text-red-600",
};

const statusIcons: Record<string, typeof Clock3> = {
  pending: Clock3,
  approved: CheckCircle2,
  published: CheckCircle2,
  rejected: XCircle,
};

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>("saved");
  const [authError, setAuthError] = useState("");
  const [showBook, setShowBook] = useState(false);
  const [showPaper, setShowPaper] = useState(false);
  const { savedKeys, handleToggleSave, selected, setSelected, shareItem, setShareItem } = useBookActions();

  const savedQuery = trpc.library.saved.list.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const uploadsQuery = trpc.submissions.mine.useQuery(undefined, { enabled: Boolean(user), retry: false });

  const savedItems = useMemo(() => {
    const data = savedQuery.data;
    if (!data) return [];
    return [...data.resources.map(resourceToItem), ...data.papers.map(paperToItem)];
  }, [savedQuery.data]);

  const uploads = uploadsQuery.data;
  const pendingCount = (uploads?.books.filter((item) => item.status === "pending").length ?? 0) + (uploads?.papers.filter((item) => item.status === "pending").length ?? 0);
  const uploadCount = (uploads?.books.length ?? 0) + (uploads?.papers.length ?? 0);

  const signIn = () => {
    setAuthError("");
    try {
      startLogin();
    } catch {
      setAuthError("Sign-in is not configured on this preview yet. Add MANUS_OAUTH_CLIENT_ID and MANUS_OAUTH_CLIENT_SECRET to .env, then restart the server.");
    }
  };

  const signOut = async () => {
    await logout();
    setLocation("/");
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[70vh] items-center justify-center py-16">
          <div className="w-full max-w-md rounded-3xl border border-border bg-white p-8 text-center shadow-[0_20px_50px_rgba(23,32,29,.06)]">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><LayoutDashboard size={26} /></div>
            <h1 className="mt-5 font-display text-2xl font-semibold text-ink">Your study dashboard</h1>
            <p className="mt-3 text-sm leading-6 text-muted">Sign in to save books, share them with classmates, add material and follow your uploads through moderation.</p>
            {authError && <p className="mt-4 rounded-xl bg-red-50 p-3 text-left text-xs font-semibold leading-5 text-red-600">{authError}</p>}
            <Button className="mt-6 w-full bg-green text-white hover:bg-green/90" onClick={signIn}><LogIn size={16} /> Sign in</Button>
            <Button asChild variant="outline" className="mt-2 w-full"><Link href="/library">Browse the library without an account</Link></Button>
            <p className="mt-4 text-xs text-muted">Reading is always free and never requires an account.</p>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow">Your dashboard</p>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Hello, {(user.name ?? "learner").split(" ")[0]}.</h1>
              <p className="mt-3 max-w-xl text-sm leading-7 text-muted">Everything you saved, uploaded and shared — in one place.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
              <Button variant="outline" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button>
            </div>
          </div>
        </section>

        <section className="container pb-20 pt-8">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="dash-stat"><Bookmark size={18} className="text-green" /><div><p className="font-display text-2xl font-semibold text-ink">{savedItems.length}</p><p className="text-xs font-semibold uppercase tracking-wider text-muted">saved resources</p></div></div>
            <div className="dash-stat"><UploadCloud size={18} className="text-green" /><div><p className="font-display text-2xl font-semibold text-ink">{uploadCount}</p><p className="text-xs font-semibold uppercase tracking-wider text-muted">uploads</p></div></div>
            <div className="dash-stat"><Clock3 size={18} className="text-green" /><div><p className="font-display text-2xl font-semibold text-ink">{pendingCount}</p><p className="text-xs font-semibold uppercase tracking-wider text-muted">awaiting review</p></div></div>
          </div>

          <div className="mt-8 flex gap-1 overflow-x-auto border-b border-border pb-px">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} onClick={() => setTab(item.id)} className={`dash-tab ${tab === item.id ? "active" : ""}`}>
                  <Icon size={15} /> {item.label}
                  {item.id === "saved" && savedItems.length > 0 && <span className="dash-count">{savedItems.length}</span>}
                  {item.id === "uploads" && uploadCount > 0 && <span className="dash-count">{uploadCount}</span>}
                </button>
              );
            })}
          </div>

          {tab === "saved" && (
            <div className="pt-8">
              {savedQuery.isLoading && <div className="book-grid">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="book-card h-80 animate-pulse bg-white" />)}</div>}
              {!savedQuery.isLoading && savedItems.length === 0 && (
                <div className="empty-state">
                  <Bookmark size={26} className="mx-auto text-muted" />
                  <p className="mt-3 font-semibold text-ink">Nothing saved yet.</p>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Tap the bookmark on any book or paper to keep it here.</p>
                  <Button asChild className="mt-5 bg-green text-white hover:bg-green/90"><Link href="/library"><BookOpen size={16} /> Browse the library</Link></Button>
                </div>
              )}
              {savedItems.length > 0 && <div className="book-grid">{savedItems.map((item) => <BookCard key={item.key} item={item} saved onOpen={setSelected} onToggleSave={handleToggleSave} onShare={setShareItem} />)}</div>}
            </div>
          )}

          {tab === "uploads" && (
            <div className="pt-8">
              {uploadsQuery.isLoading && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading your uploads…</p>}
              {!uploadsQuery.isLoading && uploadCount === 0 && (
                <div className="empty-state">
                  <UploadCloud size={26} className="mx-auto text-muted" />
                  <p className="mt-3 font-semibold text-ink">You have not uploaded anything yet.</p>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Add a book with your account or submit a past paper anonymously. Approved items appear in the public library.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button className="bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
                    <Button variant="outline" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button>
                  </div>
                </div>
              )}
              {uploadCount > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {uploads?.books.map((item) => {
                    const Icon = statusIcons[item.status] ?? Clock3;
                    return (
                      <article key={`book-${item.id}`} className="rounded-2xl border border-border bg-white p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex gap-3"><span className="paper-icon shrink-0"><BookOpen size={19} /></span><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">Book · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""}</p></div></div>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyles[item.status]}`}><Icon size={11} /> {item.status}</span>
                        </div>
                        <p className="mt-3 text-xs text-muted">Submitted {formatDate(item.createdAt)}</p>
                        {item.moderationNote && <p className="mt-3 rounded-xl bg-paper p-3 text-xs leading-5 text-muted"><span className="font-semibold text-ink">Moderator note:</span> {item.moderationNote}</p>}
                        {item.status === "approved" && <p className="mt-3 text-xs font-semibold text-green">Live in the public library.</p>}
                      </article>
                    );
                  })}
                  {uploads?.papers.map((item) => {
                    const Icon = statusIcons[item.status] ?? Clock3;
                    return (
                      <article key={`paper-${item.id}`} className="rounded-2xl border border-border bg-white p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex gap-3"><span className="paper-icon shrink-0"><FileText size={19} /></span><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">Past paper · {item.form} · {item.subject} · {item.year}</p></div></div>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyles[item.status]}`}><Icon size={11} /> {item.status}</span>
                        </div>
                        <p className="mt-3 text-xs text-muted">Submitted {formatDate(item.createdAt)}</p>
                        {item.moderationNote && <p className="mt-3 rounded-xl bg-paper p-3 text-xs leading-5 text-muted"><span className="font-semibold text-ink">Moderator note:</span> {item.moderationNote}</p>}
                        {item.status === "approved" && <p className="mt-3 text-xs font-semibold text-green">Live in the public library.</p>}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "account" && (
            <div className="grid gap-4 pt-8 lg:grid-cols-[1.2fr_.8fr]">
              <div className="rounded-2xl border border-border bg-white p-6">
                <div className="flex items-center gap-4">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-green/10 font-display text-2xl font-semibold text-green">{(user.name ?? user.email ?? "M").slice(0, 1).toUpperCase()}</span>
                  <div><p className="font-display text-xl font-semibold text-ink">{user.name ?? "Learner"}</p><p className="text-sm text-muted">{user.email ?? "No email on this account"}</p></div>
                </div>
                <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Role</dt><dd className="mt-1 font-semibold capitalize text-ink">{user.role}</dd></div>
                  <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Saved resources</dt><dd className="mt-1 font-semibold text-ink">{savedItems.length}</dd></div>
                </dl>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={signOut}><LogOut size={15} /> Sign out</Button>
                  {user.role === "admin" && <Button asChild className="bg-ink text-white hover:bg-ink/90"><Link href="/admin"><ShieldCheck size={15} /> Admin console</Link></Button>}
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-white p-6">
                <p className="font-display text-lg font-semibold text-ink">Your account, your shelf</p>
                <p className="mt-2 text-sm leading-6 text-muted">Saved resources are tied to this account. Shared links work for anyone, even without signing in.</p>
                <div className="mt-4 space-y-2 text-sm text-muted">
                  <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Save from any book card</p>
                  <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Track uploads and moderator notes</p>
                  <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Share by link or WhatsApp</p>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />

      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
      {showPaper && <SubmitPaperModal onClose={() => setShowPaper(false)} />}
      {selected && <ReaderModal item={selected} saved={savedKeys.has(selected.key)} onClose={() => setSelected(null)} onToggleSave={handleToggleSave} onShare={setShareItem} />}
      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}
    </div>
  );
}
