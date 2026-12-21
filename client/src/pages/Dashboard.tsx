import { useEffect, useMemo, useState } from "react";
import { Bell, Bookmark, BookOpen, BadgeCheck, CheckCircle2, Clock3, Code2, Download, Eye, FileText, LayoutDashboard, Loader2, LogIn, Plus, ShoppingBag, Sparkles, Trash2, Upload, UploadCloud, User, Wallet, XCircle } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { BookCard } from "@/components/library/BookCard";
import { paperToItem, resourceToItem, useLibraryCatalog } from "@/components/library/catalog";
import { ShareDialog } from "@/components/library/ShareDialog";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SubmitPaperModal } from "@/components/library/SubmitPaperModal";
import { useBookActions } from "@/components/library/useBookActions";
import { DashboardShell, AppPageHeader, type ShellNavItem } from "@/components/dashboard/DashboardShell";
import { ActivityChart, ChartLegend } from "@/components/dashboard/ActivityChart";
import { DeveloperPanel, SellingPanel, SubscriptionPanel, WalletPanel } from "@/components/account/AccountPanels";
import { AlertsPanel } from "@/components/account/AlertsPanel";
import { AvatarUpload } from "@/components/account/AvatarUpload";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { PublisherManageActions } from "@/components/library/PublisherManageActions";

type Tab = "overview" | "progress" | "saved" | "uploads" | "ai" | "money" | "alerts" | "developer" | "account";
type MoneyTab = "wallet" | "plan" | "selling";

const moneyTabs = [
  { id: "wallet", label: "Wallet", icon: Wallet },
  { id: "plan", label: "Plans", icon: BadgeCheck },
  { id: "selling", label: "Selling", icon: ShoppingBag },
] as const;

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

const aiKindLabels: Record<string, string> = {
  study_pack: "Practice pack",
  predict_questions: "Pattern guide",
  scan_paper: "Paper scan",
};

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function timeAgo(value: Date | string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function Kpi({ icon: Icon, label, value, hint }: { icon: typeof BookOpen; label: string; value: number; hint: string }) {
  return (
    <div className="app-kpi">
      <span className="app-kpi-icon"><Icon size={18} /></span>
      <div className="min-w-0">
        <p className="app-kpi-value">{value}</p>
        <p className="app-kpi-label">{label}</p>
        <p className="app-kpi-hint">{hint}</p>
      </div>
    </div>
  );
}

function AiWorkCard({ work, onRemove }: { work: { id: number; kind: string; title: string; qualification: string | null; form: string | null; subject: string | null; createdAt: Date | string; payload: unknown }; onRemove: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const payload = (work.payload ?? {}) as Record<string, unknown>;
  return (
    <article className="app-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <span className="app-kpi-icon shrink-0"><Sparkles size={17} /></span>
          <div>
            <p className="font-display text-lg font-semibold text-ink">{work.title}</p>
            <p className="mt-1 text-xs text-muted">{aiKindLabels[work.kind] ?? "AI work"}{work.subject ? ` · ${work.subject}` : ""}{work.form ? ` · ${work.form}` : ""} · {formatDate(work.createdAt)}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setOpen((value) => !value)}>{open ? "Hide" : "Open"}</Button>
          <Button variant="ghost" size="icon-sm" onClick={() => onRemove(work.id)} aria-label={`Delete ${work.title}`}><Trash2 size={15} /></Button>
        </div>
      </div>

      {open && work.kind === "study_pack" && (
        <div className="mt-4 space-y-3">
          {Array.isArray(payload.focusAreas) && (payload.focusAreas as string[]).length > 0 && (
            <div className="flex flex-wrap gap-2">{(payload.focusAreas as string[]).map((area) => <span key={area} className="rounded-full bg-green/10 px-3 py-1 text-xs font-semibold text-green">{area}</span>)}</div>
          )}
          {Array.isArray(payload.questions) && (payload.questions as Array<{ question: string; answer: string; explanation: string; difficulty: string }>).map((item, index) => (
            <div key={index} className="rounded-xl border border-border bg-paper p-4">
              <div className="flex items-start justify-between gap-4"><p className="font-semibold text-ink">{index + 1}. {item.question}</p><span className="text-[10px] font-bold uppercase tracking-wider text-muted">{item.difficulty}</span></div>
              <p className="mt-2 text-sm font-semibold text-green">Answer: {item.answer}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{item.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {open && work.kind === "predict_questions" && Array.isArray(payload.topics) && (
        <div className="mt-4 space-y-3">
          {(payload.topics as Array<{ topic: string; whyItMatters: string; practiceQuestion: string }>).map((item) => (
            <div key={item.topic} className="rounded-xl border border-border bg-paper p-4">
              <p className="font-semibold text-ink">{item.topic}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{item.whyItMatters}</p>
              <p className="mt-2 text-sm font-semibold text-green">Try: {item.practiceQuestion}</p>
            </div>
          ))}
        </div>
      )}

      {open && work.kind === "scan_paper" && (
        <div className="mt-4 space-y-2">
          {typeof payload.summary === "string" && <p className="text-sm leading-6 text-muted">{payload.summary}</p>}
          {Array.isArray(payload.detectedTopics) && (payload.detectedTopics as string[]).length > 0 && <p className="text-xs font-semibold text-ink">Topics: <span className="font-normal text-muted">{(payload.detectedTopics as string[]).join(" · ")}</span></p>}
          {Array.isArray(payload.suggestedQuestions) && (payload.suggestedQuestions as Array<{ question: string; answer: string }>).map((item, index) => (
            <div key={index} className="rounded-xl border border-border bg-paper p-4">
              <p className="font-semibold text-ink">{item.question}</p>
              <p className="mt-1 text-sm font-semibold text-green">Answer: {item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<Tab>(() => {
    const requested = new URLSearchParams(search).get("tab");
    return requested === "money" || requested === "alerts" || requested === "saved" || requested === "uploads" || requested === "ai" || requested === "developer" || requested === "account" || requested === "progress" ? requested : "overview";
  });
  const [moneyTab, setMoneyTab] = useState<MoneyTab>(() => {
    const requested = new URLSearchParams(search).get("money");
    return requested === "plan" || requested === "selling" ? requested : "wallet";
  });
  const [showBook, setShowBook] = useState(false);
  const [showPaper, setShowPaper] = useState(false);
  const { savedKeys, handleToggleSave, openItem, shareItem, setShareItem } = useBookActions();
  const { items: catalogItems } = useLibraryCatalog();

  const savedQuery = trpc.library.saved.list.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const uploadsQuery = trpc.submissions.mine.useQuery(undefined, {
    enabled: Boolean(user),
    retry: false,
    // Refresh while a book is still in the automatic check.
    refetchInterval: (query) => (query.state.data?.books.some((book) => book.autoReviewStatus === "queued" || book.autoReviewStatus === "validating") ? 3000 : false),
  });
  const managedQuery = trpc.publishers.managed.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const progressQuery = trpc.publishers.progress.useQuery(undefined, { enabled: Boolean(user && user.role !== "admin"), retry: false });
  const [shelfQuery, setShelfQuery] = useState("");
  const [shelfVisible, setShelfVisible] = useState(24);
  const [progressQueryText, setProgressQueryText] = useState("");
  const [progressVisible, setProgressVisible] = useState(24);
  const [pendingAiId, setPendingAiId] = useState<number | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const summaryQuery = trpc.dashboard.summary.useQuery(undefined, { enabled: Boolean(user && user.role !== "admin"), retry: false });
  const aiWorkQuery = trpc.aiWork.list.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const walletQuery = trpc.wallet.summary.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const planQuery = trpc.subscription.status.useQuery(undefined, { enabled: Boolean(user), retry: false });

  const savedItems = useMemo(() => {
    const data = savedQuery.data;
    if (!data) return [];
    return [...data.resources.map(resourceToItem), ...data.papers.map(paperToItem)];
  }, [savedQuery.data]);

  useEffect(() => {
    if (user?.role === "admin") setLocation("/admin", { replace: true });
  }, [user, setLocation]);

  const uploads = uploadsQuery.data;
  const pendingCount = (uploads?.books.filter((item) => item.status === "pending").length ?? 0) + (uploads?.papers.filter((item) => item.status === "pending").length ?? 0);
  const uploadCount = (uploads?.books.length ?? 0) + (uploads?.papers.length ?? 0);
  const shelfItems = (managedQuery.data ?? []).filter((item) => item.kind !== "bookSubmission");
  const visibleShelf = shelfItems.filter((item) => {
    const haystack = `${item.title} ${item.subject ?? ""} ${item.form ?? ""}`.toLowerCase();
    return haystack.includes(shelfQuery.trim().toLowerCase());
  });
  const summary = summaryQuery.data;
  const aiSavedCount = aiWorkQuery.data?.length ?? 0;
  const publisherProgress = progressQuery.data;
  const isPublisher = Boolean(publisherProgress?.isPublisher);
  const currentlyReading = (summary?.continueReading ?? []).filter((row) => row.page < row.totalPages);
  const finishedReading = (summary?.continueReading ?? []).filter((row) => row.page >= row.totalPages);
  const visibleProgressTitles = (publisherProgress?.titles ?? []).filter((item) => {
    const haystack = `${item.title} ${item.subject ?? ""} ${item.form ?? ""} ${item.status}`.toLowerCase();
    return haystack.includes(progressQueryText.trim().toLowerCase());
  });

  const nav: ShellNavItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    ...(isPublisher ? [{ id: "progress", label: "Progress", icon: Eye }] : []),
    { id: "money", label: "Wallet & plan", icon: Wallet },
    { id: "alerts", label: "Alerts", icon: Bell },
    { id: "saved", label: "Saved library", icon: Bookmark, badge: savedItems.length || undefined },
    { id: "uploads", label: "My uploads", icon: UploadCloud, badge: uploadCount || undefined },
    { id: "ai", label: "AI library", icon: Sparkles, badge: aiSavedCount || undefined },
    { id: "developer", label: "Developer tools", icon: Code2 },
    { id: "account", label: "Account", icon: User },
  ];

  const removeAiWork = trpc.aiWork.remove.useMutation({
    onMutate: async ({ id }) => {
      await utils.aiWork.list.cancel();
      const previous = utils.aiWork.list.getData();
      utils.aiWork.list.setData(undefined, (current) => current?.filter((work) => work.id !== id));
      return { previous };
    },
    onSuccess: () => {
      toast.success("Removed from your AI library");
      void utils.aiWork.list.invalidate();
      void utils.dashboard.summary.invalidate();
    },
    onError: (error, _input, context) => {
      if (context?.previous) utils.aiWork.list.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });

  const signOut = async () => {
    await logout();
    setLocation("/");
  };

  const resumeReading = (itemType: "paper" | "resource", itemId: number, page: number) => {
    const item = catalogItems.find((entry) => entry.itemType === itemType && entry.id === itemId);
    if (!item) {
      toast.error("This item is no longer in the library.");
      return;
    }
    setLocation(`/read/${item.itemType}/${item.id}?page=${page}`);
  };

  if (loading || (user && user.role === "admin")) {
    return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <main className="container flex min-h-screen items-center justify-center py-16">
          <div className="w-full max-w-md rounded-3xl border border-border bg-white p-8 text-center shadow-[0_20px_50px_rgba(23,32,29,.06)]">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><LayoutDashboard size={26} /></div>
            <h1 className="mt-5 font-display text-2xl font-semibold text-ink">Your learning dashboard</h1>
            <p className="mt-3 text-sm leading-6 text-muted">Sign in to follow your reading progress, save books, keep AI study work and add material to the library.</p>
            <Button className="mt-6 w-full bg-green text-white hover:bg-green/90" onClick={() => setLocation(`/signin?returnTo=${encodeURIComponent(`/dashboard${search ? `?${search}` : ""}`)}`)}><LogIn size={16} /> Sign in</Button>
            <Button asChild variant="outline" className="mt-2 w-full"><Link href="/library">Browse the library without an account</Link></Button>
            <p className="mt-4 text-xs text-muted">Reading is always free and never requires an account.</p>
          </div>
        </main>
      </div>
    );
  }

  const firstName = (user.name ?? "learner").split(" ")[0];

  return (
    <DashboardShell role="user" nav={nav} active={tab} onNavigate={(id) => setTab(id as Tab)} user={user} onSignOut={() => setConfirmSignOut(true)}>
      {tab === "overview" && (
        <>
          <AppPageHeader
            eyebrow="Overview"
            title={`Hello, ${firstName}.`}
            description="Your reading, downloads and saved work in one place."
            actions={<><Button className="bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button><Button variant="outline" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button></>}
          />

          <div className="app-kpi-grid">
            <Kpi icon={BookOpen} label="Books read" value={summary?.totals.booksRead ?? 0} hint="Distinct titles opened" />
            <Kpi icon={Download} label="Downloads" value={summary?.totals.downloads ?? 0} hint="Files saved to your device" />
            <Kpi icon={Bookmark} label="Saved" value={summary?.totals.saved ?? savedItems.length} hint="On your shelf" />
            <Kpi icon={Sparkles} label="AI packs kept" value={summary?.totals.aiSaved ?? aiSavedCount} hint="Saved study work" />
            <Kpi icon={Clock3} label="In progress" value={summary?.totals.inProgress ?? 0} hint="Books you can resume" />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={() => { setMoneyTab("wallet"); setTab("money"); }} className="app-panel flex items-center justify-between gap-4 text-left transition hover:border-green/50">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Wallet balance</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">MK {(walletQuery.data?.balanceMwk ?? 0).toLocaleString("en-US")}</p>
                <p className="mt-1 text-xs text-muted">Top up, withdraw and see sales earnings</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Wallet size={20} /></span>
            </button>
            <button type="button" onClick={() => { setMoneyTab("plan"); setTab("money"); }} className="app-panel flex items-center justify-between gap-4 text-left transition hover:border-green/50">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{planQuery.data?.plan === "developer" ? "Developer plan" : "Mabuku Plus"}</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">{planQuery.data?.active ? "Active" : "Not active"}</p>
                <p className="mt-1 text-xs text-muted">{planQuery.data?.active ? `Renews in ${planQuery.data.daysLeft ?? 0} days` : "Go ad-free with unlimited downloads"}</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-yellow/20 text-[#8b641c]"><BadgeCheck size={20} /></span>
            </button>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
            <section className="app-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="app-panel-title">Reading activity</p><p className="mt-1 text-xs text-muted">Views and downloads over the last 14 days</p></div>
                <ChartLegend />
              </div>
              <div className="mt-4">
                {summaryQuery.isLoading ? <div className="flex h-[250px] items-center justify-center text-muted"><Loader2 className="animate-spin" /></div> : <ActivityChart data={summary?.daily ?? []} />}
              </div>
            </section>

            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Continue reading</p><BookOpen size={16} className="text-muted" /></div>
              <div className="mt-3 space-y-2.5">
                {summary?.continueReading.length ? summary.continueReading.slice(0, 8).map((row) => (
                  <button key={`${row.itemType}-${row.itemId}`} type="button" onClick={() => resumeReading(row.itemType, row.itemId, row.page)} className="app-continue">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{row.title}</p>
                      <span className="shrink-0 text-[11px] font-bold text-green">{row.percent}%</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">{row.subject ?? row.form ?? "Library item"} · page {row.page} of {row.totalPages}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-green" style={{ width: `${Math.max(3, row.percent)}%` }} /></div>
                  </button>
                )) : <p className="rounded-xl bg-paper p-4 text-sm text-muted">Open a book in the reader and your page is kept here automatically.</p>}
              </div>
            </section>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Recent activity</p><span className="text-xs text-muted">Views & downloads</span></div>
              <div className="mt-3 divide-y divide-border">
                {summary?.recent.length ? summary.recent.map((row, index) => (
                  <div key={`${row.itemType}-${row.itemId}-${index}`} className="flex items-center gap-3 py-2.5">
                    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${row.kind === "view" ? "bg-green/10 text-green" : "bg-yellow/20 text-[#8b641c]"}`}>{row.kind === "view" ? <Eye size={15} /> : <Download size={15} />}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink">{row.title}</p><p className="text-xs text-muted">{row.kind === "view" ? "Viewed" : "Downloaded"} · {timeAgo(row.createdAt)}</p></div>
                  </div>
                )) : <p className="py-4 text-sm text-muted">Nothing yet — open a book from the library to start your history.</p>}
              </div>
            </section>

            <section className="app-panel">
              <p className="app-panel-title">Jump back in</p>
              <div className="mt-3 grid gap-2">
                <Link href="/library" className="app-quick"><BookOpen size={16} /> Browse the library</Link>
                <button type="button" className="app-quick" onClick={() => { setMoneyTab("wallet"); setTab("money"); }}><Wallet size={16} /> Wallet &amp; plan</button>
                <Link href="/ai-lab" className="app-quick"><Sparkles size={16} /> Open the AI study lab</Link>
                <button type="button" className="app-quick" onClick={() => setShowBook(true)}><Upload size={16} /> Add a book</button>
                <button type="button" className="app-quick" onClick={() => setShowPaper(true)}><FileText size={16} /> Submit a past paper</button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Uploads</p><p className="mt-1 font-display text-xl font-semibold text-ink">{uploadCount}</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Awaiting review</p><p className="mt-1 font-display text-xl font-semibold text-ink">{pendingCount}</p></div>
              </div>
            </section>
          </div>

          {isPublisher && publisherProgress && (
            <section className="app-panel mt-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="app-panel-title">Publisher progress</p>
                  <p className="mt-1 text-xs text-muted">Views, downloads, sales and reading on your account</p>
                </div>
                <Button variant="outline" onClick={() => setTab("progress")}>See all progress</Button>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Live titles</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress.totals.live}</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Views on your books</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress.totals.views}</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Downloads</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress.totals.downloads}</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Sales</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress.totals.sales}</p></div>
              </div>
            </section>
          )}
        </>
      )}

      {tab === "progress" && (
        <>
          <AppPageHeader
            eyebrow="Progress"
            title="Your reading and publishing"
            description="Books you have opened, books you are still reading, and how every title on your publisher shelf is doing."
          />
          {!isPublisher && !progressQuery.isLoading && (
            <div className="app-panel text-center">
              <p className="font-semibold text-ink">Publisher progress appears after you add a book or paper.</p>
              <Button className="mt-4 bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
            </div>
          )}
          {(isPublisher || progressQuery.isLoading) && (
            <>
              <div className="app-kpi-grid">
                <Kpi icon={BookOpen} label="Live titles" value={publisherProgress?.totals.live ?? 0} hint="On the public shelf" />
                <Kpi icon={Eye} label="Views" value={publisherProgress?.totals.views ?? 0} hint="Opens on your titles" />
                <Kpi icon={Download} label="Downloads" value={publisherProgress?.totals.downloads ?? 0} hint="Files saved from your titles" />
                <Kpi icon={ShoppingBag} label="Sales" value={publisherProgress?.totals.sales ?? 0} hint="Paid copies sold" />
                <Kpi icon={Wallet} label="Earned" value={publisherProgress?.totals.earningsMwk ?? 0} hint="Your share after commission, in MWK" />
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">All titles</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress?.totals.titles ?? 0}</p></div>
                <div className="rounded-xl bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Awaiting review</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress?.totals.pending ?? 0}</p></div>
                <div className="rounded-xl bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Archived</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress?.totals.archived ?? 0}</p></div>
                <div className="rounded-xl bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Rejected</p><p className="mt-1 font-display text-xl font-semibold text-ink">{publisherProgress?.totals.rejected ?? 0}</p></div>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                <section className="app-panel">
                  <p className="app-panel-title">Currently reading</p>
                  <p className="mt-1 text-xs text-muted">Books and papers you can pick up from the last page</p>
                  <div className="mt-3 space-y-2.5">
                    {currentlyReading.length ? currentlyReading.map((row) => (
                      <button key={`reading-${row.itemType}-${row.itemId}`} type="button" onClick={() => resumeReading(row.itemType, row.itemId, row.page)} className="app-continue">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{row.title}</p>
                          <span className="shrink-0 text-[11px] font-bold text-green">{row.percent}%</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted">{row.subject ?? row.form ?? "Library item"} · page {row.page} of {row.totalPages} · {timeAgo(row.updatedAt)}</p>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-green" style={{ width: `${Math.max(3, row.percent)}%` }} /></div>
                      </button>
                    )) : <p className="rounded-xl bg-paper p-4 text-sm text-muted">You are not in the middle of a book right now.</p>}
                  </div>
                </section>
                <section className="app-panel">
                  <p className="app-panel-title">Books you have read</p>
                  <p className="mt-1 text-xs text-muted">Titles you opened, plus any you finished in the reader</p>
                  <div className="mt-3 divide-y divide-border">
                    {(summary?.booksOpened ?? []).length ? summary?.booksOpened.map((row) => (
                      <button key={`opened-${row.itemType}-${row.itemId}`} type="button" onClick={() => resumeReading(row.itemType, row.itemId, 1)} className="flex w-full items-center gap-3 py-2.5 text-left">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-green/10 text-green"><BookOpen size={15} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{row.title}</p>
                          <p className="text-xs text-muted">{row.subject ?? row.form ?? "Library item"} · opened {timeAgo(row.viewedAt)}{finishedReading.some((item) => item.itemType === row.itemType && item.itemId === row.itemId) ? " · finished" : ""}</p>
                        </div>
                      </button>
                    )) : <p className="py-4 text-sm text-muted">Open a book from the library to start this list.</p>}
                  </div>
                </section>
              </div>

              <section className="app-panel mt-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="app-panel-title">Every title on your shelf</p>
                    <p className="mt-1 text-xs text-muted">Views, downloads and sales for each book or paper you published</p>
                  </div>
                  <input value={progressQueryText} onChange={(event) => setProgressQueryText(event.target.value)} placeholder="Search your titles" className="h-10 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-green" />
                </div>
                {progressQuery.isLoading && <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading publisher progress…</p>}
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted">
                        <th className="py-2 pr-3">Title</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Views</th>
                        <th className="py-2 pr-3">Downloads</th>
                        <th className="py-2">Sales</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleProgressTitles.slice(0, progressVisible).map((item) => (
                        <tr key={`${item.kind}-${item.id}`} className="border-b border-border/70">
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-ink">{item.title}</p>
                            <p className="text-xs text-muted">{item.kind === "paper" ? "Past paper" : item.kind === "listing" ? "Book for sale" : item.kind === "bookSubmission" ? "Submission" : "Book"}{item.form ? ` · ${item.form}` : ""}{item.subject ? ` · ${item.subject}` : ""}</p>
                          </td>
                          <td className="py-2.5 pr-3 capitalize text-muted">{item.status}</td>
                          <td className="py-2.5 pr-3 text-ink">{item.views}</td>
                          <td className="py-2.5 pr-3 text-ink">{item.downloads}</td>
                          <td className="py-2.5 text-ink">{item.sales}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!progressQuery.isLoading && visibleProgressTitles.length === 0 && <p className="mt-4 text-sm text-muted">No titles match that search.</p>}
                {visibleProgressTitles.length > progressVisible && <Button variant="outline" className="mt-4" onClick={() => setProgressVisible((count) => count + 24)}>Show more</Button>}
              </section>
            </>
          )}
        </>
      )}

      {tab === "money" && (
        <>
          <AppPageHeader
            eyebrow="Money"
            title="Wallet, plan and selling"
            description="Top up, withdraw, manage your plan and sell your own material — all from your dashboard."
            actions={<Button asChild variant="outline"><Link href="/library"><BookOpen size={15} /> Browse the library</Link></Button>}
          />
          <div className="mb-4 inline-flex flex-wrap gap-1 rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(23,32,29,.06)]">
            {moneyTabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMoneyTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${moneyTab === id ? "bg-green text-white" : "text-muted hover:text-ink"}`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          {moneyTab === "wallet" && <WalletPanel />}
          {moneyTab === "plan" && <SubscriptionPanel />}
          {moneyTab === "selling" && <SellingPanel />}
        </>
      )}

      {tab === "alerts" && (
        <>
          <AppPageHeader eyebrow="News & alerts" title="Library alerts" description="Choose the level, form or programme you study and we email you when matching books and past papers are added." />
          <AlertsPanel email={user.email} />
        </>
      )}

      {tab === "developer" && (
        <>
          <AppPageHeader
            eyebrow="Developer & institution"
            title="Developer tools"
            description="API keys, catalog sync, uploads and signed webhooks for your school or system."
            actions={<Button asChild variant="outline"><Link href="/developers"><FileText size={15} /> API reference</Link></Button>}
          />
          <DeveloperPanel onOpenPlan={() => { setMoneyTab("plan"); setTab("money"); }} />
        </>
      )}

      {tab === "saved" && (
        <>
          <AppPageHeader eyebrow="Your shelf" title="Saved library" description="Books and papers you keep for later. Shared links keep working even when you are signed out." actions={<Button asChild variant="outline"><Link href="/library"><BookOpen size={15} /> Browse more</Link></Button>} />
          {savedQuery.isLoading && <div className="book-grid">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="book-card h-80 animate-pulse bg-white" />)}</div>}
          {!savedQuery.isLoading && savedItems.length === 0 && (
            <div className="app-panel text-center">
              <Bookmark size={26} className="mx-auto text-muted" />
              <p className="mt-3 font-semibold text-ink">Nothing saved yet.</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Tap the bookmark on any book or paper to keep it here.</p>
              <Button asChild className="mt-5 bg-green text-white hover:bg-green/90"><Link href="/library"><BookOpen size={16} /> Browse the library</Link></Button>
            </div>
          )}
          {savedItems.length > 0 && <div className="book-grid">{savedItems.map((item) => <BookCard key={item.key} item={item} saved onOpen={openItem} onToggleSave={handleToggleSave} onShare={setShareItem} />)}</div>}
        </>
      )}

      {tab === "uploads" && (
        <>
          <AppPageHeader eyebrow="Contributions" title="My uploads" description="Follow each submission, then archive or delete books on your publisher shelf." actions={<><Button className="bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button><Button variant="outline" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button></>} />
          {uploadsQuery.isLoading && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading your uploads…</p>}
          {!uploadsQuery.isLoading && uploadCount === 0 && shelfItems.length === 0 && (
            <div className="app-panel text-center">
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
                  <article key={`book-${item.id}`} className="app-panel">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex gap-3"><span className="app-kpi-icon shrink-0"><BookOpen size={18} /></span><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">Book · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""}</p></div></div>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyles[item.status]}`}><Icon size={11} /> {item.status}</span>
                    </div>
                    <p className="mt-3 text-xs text-muted">Submitted {formatDate(item.createdAt)}</p>
                    {(item.autoReviewStatus === "queued" || item.autoReviewStatus === "validating") && <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#8b641c]"><Loader2 size={13} className="animate-spin" /> Under validation, please wait…</p>}
                    {item.status === "pending" && item.autoReviewStatus === "needs_review" && <p className="mt-3 text-xs text-muted">Passed most automatic checks. A moderator is taking a quick look.</p>}
                    {item.moderationNote && <p className="mt-3 whitespace-pre-line rounded-xl bg-paper p-3 text-xs leading-5 text-muted"><span className="font-semibold text-ink">{item.autoReviewStatus && !item.reviewedBy ? "Automatic check:" : "Moderator note:"}</span> {item.moderationNote}</p>}
                    {item.status === "approved" && <p className="mt-3 text-xs font-semibold text-green">Live in the public library. Manage it from your shelf below.</p>}
                    {item.status !== "approved" && <PublisherManageActions kind="bookSubmission" id={item.id} />}
                  </article>
                );
              })}
              {uploads?.papers.map((item) => {
                const Icon = statusIcons[item.status] ?? Clock3;
                return (
                  <article key={`paper-${item.id}`} className="app-panel">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex gap-3"><span className="app-kpi-icon shrink-0"><FileText size={18} /></span><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">Past paper · {item.form} · {item.subject} · {item.year}</p></div></div>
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
          {(managedQuery.isLoading || shelfItems.length > 0) && (
            <div className="mt-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">Your publisher shelf</h2>
                  <p className="mt-1 text-sm text-muted">Archive hides a book from learners. Delete removes it from your shelf.</p>
                </div>
                <input value={shelfQuery} onChange={(event) => setShelfQuery(event.target.value)} placeholder="Search your shelf" className="h-10 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-green" />
              </div>
              {managedQuery.isLoading && <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading your shelf…</p>}
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {visibleShelf.slice(0, shelfVisible).map((item) => (
                  <article key={`${item.kind}-${item.id}`} className="app-panel">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-lg font-semibold text-ink">{item.title}</p>
                        <p className="mt-1 text-xs text-muted">{item.kind === "paper" ? "Past paper" : item.kind === "listing" ? "Book for sale" : "Book"}{item.form ? ` · ${item.form}` : ""}{item.subject ? ` · ${item.subject}` : ""}</p>
                      </div>
                      <span className={`inline-flex items-center rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${item.archived ? "bg-yellow/20 text-[#8b641c]" : "bg-green/10 text-green"}`}>{item.archived ? "archived" : "live"}</span>
                    </div>
                    <PublisherManageActions kind={item.kind} id={item.id} archived={item.archived} canArchive={!item.archived} />
                  </article>
                ))}
              </div>
              {!managedQuery.isLoading && shelfItems.length > 0 && visibleShelf.length === 0 && <p className="mt-4 text-sm text-muted">No shelf titles match that search.</p>}
              {visibleShelf.length > shelfVisible && <Button variant="outline" className="mt-4" onClick={() => setShelfVisible((count) => count + 24)}>Show more</Button>}
            </div>
          )}
        </>
      )}

      {tab === "ai" && (
        <>
          <AppPageHeader eyebrow="AI study work" title="Your AI library" description="Practice packs, pattern guides and paper scans you saved. Generate more in the AI study lab, then press Save to dashboard." actions={<Button asChild className="bg-green text-white hover:bg-green/90"><Link href="/ai-lab"><Sparkles size={15} /> Open the AI lab</Link></Button>} />
          {aiWorkQuery.isLoading && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading saved AI work…</p>}
          {!aiWorkQuery.isLoading && aiSavedCount === 0 && (
            <div className="app-panel text-center">
              <Sparkles size={26} className="mx-auto text-muted" />
              <p className="mt-3 font-semibold text-ink">No saved AI work yet.</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Create a practice pack or scan a paper, then save it here to revise from it later.</p>
              <Button asChild className="mt-5 bg-green text-white hover:bg-green/90"><Link href="/ai-lab"><Sparkles size={16} /> Try the AI study lab</Link></Button>
            </div>
          )}
          {aiSavedCount > 0 && (
            <div className="grid gap-4 xl:grid-cols-2">
              {aiWorkQuery.data?.map((work) => <AiWorkCard key={work.id} work={work} onRemove={(id) => setPendingAiId(id)} />)}
            </div>
          )}
        </>
      )}

      {tab === "account" && (
        <>
          <AppPageHeader eyebrow="Settings" title="Your account" description="Update your name and bio, then review what your account holds." />
          <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
            <div className="app-panel">
              <div className="flex items-center gap-4">
                <div><p className="font-display text-xl font-semibold text-ink">{user.name ?? "Learner"}</p><p className="text-sm text-muted">{user.email ?? "No email on this account"}</p></div>
              </div>
              <div className="mt-4"><AvatarUpload name={user.name} avatarUrl={"avatarUrl" in user ? user.avatarUrl : null} /></div>
              <Link href={`/publishers/u/${user.id}`} className="mt-3 inline-block text-sm font-semibold text-green">View my publisher profile</Link>
              <ProfileEditor name={user.name ?? ""} bio={"bio" in user ? user.bio ?? "" : ""} />
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Role</dt><dd className="mt-1 font-semibold capitalize text-ink">{user.role}</dd></div>
                <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Member since</dt><dd className="mt-1 font-semibold text-ink">{formatDate(user.createdAt)}</dd></div>
                <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Books read</dt><dd className="mt-1 font-semibold text-ink">{summary?.totals.booksRead ?? 0}</dd></div>
                <div className="rounded-xl bg-paper p-4"><dt className="text-[10px] font-bold uppercase tracking-wider text-muted">Saved resources</dt><dd className="mt-1 font-semibold text-ink">{savedItems.length}</dd></div>
              </dl>
            </div>
            <div className="app-panel">
              <p className="app-panel-title">Your account, your shelf</p>
              <p className="mt-2 text-sm leading-6 text-muted">Saved resources, reading progress and AI study work are tied to this account. Shared links work for anyone, even without signing in.</p>
              <div className="mt-4 space-y-2 text-sm text-muted">
                <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Reading progress saved automatically</p>
                <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Track uploads and moderator notes</p>
                <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Keep AI study work for revision</p>
                <p className="flex items-center gap-2"><CheckCircle2 size={15} className="text-green" /> Share by link or WhatsApp</p>
              </div>
              <Button variant="outline" className="mt-5" onClick={() => setConfirmSignOut(true)}>Sign out</Button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingAiId !== null}
        title="Delete this AI work?"
        description="This removes the saved pack from your AI library. This cannot be undone."
        confirmLabel="Yes, delete"
        danger
        pending={removeAiWork.isPending}
        onConfirm={() => {
          if (pendingAiId !== null) removeAiWork.mutate({ id: pendingAiId }, { onSettled: () => setPendingAiId(null) });
        }}
        onClose={() => { if (!removeAiWork.isPending) setPendingAiId(null); }}
      />
      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out?"
        description="You will need to sign in again to see your dashboard, saved books and wallet."
        confirmLabel="Yes, sign out"
        onConfirm={() => { setConfirmSignOut(false); void signOut(); }}
        onClose={() => setConfirmSignOut(false)}
      />
      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
      {showPaper && <SubmitPaperModal onClose={() => setShowPaper(false)} />}
      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}
    </DashboardShell>
  );
}

