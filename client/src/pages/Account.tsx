import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Loader2, Store, Wallet as WalletIcon } from "lucide-react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSeo } from "@/lib/seo";
import { SellingPanel, SubscriptionPanel, WalletPanel } from "@/components/account/AccountPanels";
import { AvatarUpload } from "@/components/account/AvatarUpload";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";

const tabs = [
  { id: "wallet", label: "Wallet", icon: WalletIcon },
  { id: "subscription", label: "Subscription", icon: BadgeCheck },
  { id: "selling", label: "Selling", icon: Store },
] as const;

type TabId = (typeof tabs)[number]["id"];

export default function AccountPage() {
  const { user, loading, logout } = useAuth();
  const search = useSearch();
  const requested = useMemo(() => new URLSearchParams(search).get("tab"), [search]);
  const initialTab: TabId = requested === "subscription" || requested === "selling" ? requested : "wallet";
  const [tab, setTab] = useState<TabId>(initialTab);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useSeo({
    title: "Your account — Wallet, subscription and selling | Find Mabuku",
    description: "Top up your Mabuku wallet, subscribe for ad-free downloads, sell books and withdraw earnings to Airtel Money or TNM Mpamba.",
    canonicalPath: "/account",
  });

  useEffect(() => {
    if (requested === "subscription" || requested === "selling") setTab(requested);
  }, [requested]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
          <WalletIcon size={32} className="text-green" />
          <h1 className="mt-4 font-display text-3xl font-semibold">Sign in to open your account</h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted">Your wallet, subscription and seller tools live here.</p>
          <div className="mt-6 flex gap-2">
            <Link href={`/signin?returnTo=${encodeURIComponent(requested === "subscription" ? "/account?tab=subscription" : "/account")}`}><Button className="bg-green text-white hover:bg-green/90">Sign in</Button></Link>
            <Link href="/library?price=sale"><Button variant="outline">Books for sale</Button></Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (user.role === "admin") {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
          <BadgeCheck size={32} className="text-green" />
          <h1 className="mt-4 font-display text-3xl font-semibold">This is the learner account area</h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted">Admin accounts only perform administrative work. Revenue, deposits and withdrawals are in the admin console.</p>
          <div className="mt-6 flex gap-2">
            <Link href="/admin"><Button className="bg-green text-white hover:bg-green/90">Open admin console</Button></Link>
            <Link href="/library?price=sale"><Button variant="outline">Books for sale</Button></Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main className="container py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <PublisherAvatar name={user.name ?? user.email ?? "M"} src={"avatarUrl" in user ? user.avatarUrl : null} />
            <div>
              <p className="eyebrow">Your account</p>
              <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{user.name ?? user.email ?? "Mabuku learner"}</h1>
              <p className="mt-1 text-sm text-muted">{user.email ?? "Signed in"} · one account for the website and the app.</p>
            </div>
          </div>
          <Button variant="outline" onClick={() => setConfirmSignOut(true)}>Sign out</Button>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-white p-4">
          <AvatarUpload name={user.name} avatarUrl={"avatarUrl" in user ? user.avatarUrl : null} />
          {"bio" in user && user.bio ? <p className="mt-3 text-sm leading-6 text-muted">{user.bio}</p> : null}
          <ProfileEditor name={user.name ?? ""} bio={"bio" in user ? user.bio ?? "" : ""} />
          <Link href={`/publishers/u/${user.id}`} className="mt-3 inline-block text-sm font-semibold text-green">View my publisher profile</Link>
        </div>

        <div className="mt-7 inline-flex flex-wrap gap-1 rounded-2xl border border-border bg-white p-1 shadow-sm">
          {tabs.map((entry) => {
            const Icon = entry.icon;
            return (
              <button key={entry.id} type="button" onClick={() => setTab(entry.id)} className={`inline-flex items-center gap-1.5 rounded-[11px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition ${tab === entry.id ? "bg-green text-white shadow-sm" : "text-muted hover:bg-paper hover:text-ink"}`}>
                <Icon size={14} /> {entry.label}
              </button>
            );
          })}
        </div>

        <div className="mt-5">
          {tab === "wallet" && <WalletPanel />}
          {tab === "subscription" && <SubscriptionPanel />}
          {tab === "selling" && <SellingPanel />}
        </div>
      </main>
      <SiteFooter />
      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out?"
        description="You will need to sign in again to see your wallet, saved books and seller tools."
        confirmLabel="Yes, sign out"
        onConfirm={() => { setConfirmSignOut(false); void logout().then(() => window.location.assign("/")); }}
        onClose={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
