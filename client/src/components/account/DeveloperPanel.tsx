import { useEffect, useState } from "react";
import { Copy, KeyRound, Loader2, Plus, ShieldCheck, Trash2, Webhook } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { trpc } from "@/lib/trpc";
import { formatMoneyDate, Field, inputClass } from "@/components/account/accountShared";

export const orgTypes = [
  { id: "school", label: "School" },
  { id: "college", label: "College" },
  { id: "university", label: "University" },
  { id: "company", label: "Company" },
  { id: "other", label: "Other" },
] as const;

export const developerEventLabels: Record<string, string> = {
  "item.published": "Book or paper published",
  "item.updated": "Item updated",
  "item.removed": "Item removed",
  "upload.received": "Upload received",
  "upload.published": "Upload approved",
};

export function DeveloperPanel({ onOpenPlan }: { onOpenPlan?: () => void }) {
  const utils = trpc.useUtils();
  const overview = trpc.developer.overview.useQuery();
  const access = overview.data;
  const allowed = Boolean(access?.allowed);

  const [profile, setProfile] = useState({
    orgName: "",
    orgType: "school" as (typeof orgTypes)[number]["id"],
    contactName: "",
    contactPhone: "",
    website: "",
    useCase: "",
  });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [pendingKeyId, setPendingKeyId] = useState<number | null>(null);
  const [pendingHookId, setPendingHookId] = useState<number | null>(null);
  useEffect(() => {
    const account = access?.account;
    if (!account || profileLoaded) return;
    setProfile({
      orgName: account.orgName,
      orgType: account.orgType,
      contactName: account.contactName ?? "",
      contactPhone: account.contactPhone ?? "",
      website: account.website ?? "",
      useCase: account.useCase ?? "",
    });
    setProfileLoaded(true);
  }, [access?.account, profileLoaded]);

  const [keyLabel, setKeyLabel] = useState("Production key");
  const [newKey, setNewKey] = useState<{ publicKey: string; secretKey: string } | null>(null);
  const [hookUrl, setHookUrl] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>(["item.published", "item.updated"]);
  const [newHookSecret, setNewHookSecret] = useState<string | null>(null);

  const refresh = () => utils.developer.overview.invalidate();

  const saveProfile = trpc.developer.saveProfile.useMutation({
    onSuccess: async () => { toast.success("Organisation details saved."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const createKey = trpc.developer.createKey.useMutation({
    onSuccess: async (result) => {
      setNewKey(result);
      toast.success("Key created. Copy the secret now — it is shown once.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const revokeKey = trpc.developer.revokeKey.useMutation({
    onSuccess: async () => { toast.success("Key revoked."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const createWebhook = trpc.developer.createWebhook.useMutation({
    onSuccess: async (result) => {
      setNewHookSecret(result.secret);
      setHookUrl("");
      toast.success("Webhook created. Copy the signing secret now.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const updateWebhook = trpc.developer.updateWebhook.useMutation({
    onSuccess: async () => { await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const removeWebhook = trpc.developer.removeWebhook.useMutation({
    onSuccess: async () => { toast.success("Webhook removed."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error("Could not copy. Select the text manually.");
    }
  };

  const toggleEvent = (event: string, checked: boolean) => {
    setHookEvents((current) => (checked ? [...current, event] : current.filter((entry) => entry !== event)));
  };

  if (overview.isLoading) {
    return <div className="app-panel flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading developer tools…</div>;
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-green p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">Developer access</p>
            <p className="mt-2 font-display text-2xl font-semibold">{allowed ? access?.account?.orgName : "Activate the developer plan"}</p>
            <p className="mt-1 max-w-xl text-xs leading-6 text-white/70">
              {allowed
                ? "Your API keys and webhooks are live. Every request counts against this month's quota."
                : "The developer plan unlocks API keys, catalog sync, uploads and signed webhooks. Save your organisation details below, then choose the plan."}
            </p>
          </div>
          {!allowed && (
            <div className="flex flex-col gap-2">
              {onOpenPlan && <Button className="bg-white text-green hover:bg-white/90" onClick={onOpenPlan}>Choose the developer plan</Button>}
              <Button asChild variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link href="/developers">Read the API docs</Link></Button>
            </div>
          )}
        </div>
        {!allowed && access?.reasons.length ? (
          <ul className="mt-4 space-y-1.5">
            {access.reasons.map((reason) => (
              <li key={reason} className="flex gap-2 text-xs text-white/80"><ShieldCheck size={14} className="mt-0.5 shrink-0" /> {reason}</li>
            ))}
          </ul>
        ) : null}
        {allowed && access && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">API requests · {access.usage.month}</p>
              <p className="mt-1 font-display text-xl font-semibold">{access.usage.requests.toLocaleString()} <span className="text-sm font-normal text-white/60">of {access.usage.requestLimit.toLocaleString()}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round((access.usage.requests / Math.max(1, access.usage.requestLimit)) * 100))}%` }} /></div>
            </div>
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Uploads · {access.usage.month}</p>
              <p className="mt-1 font-display text-xl font-semibold">{access.usage.uploads.toLocaleString()} <span className="text-sm font-normal text-white/60">of {access.usage.uploadLimit.toLocaleString()}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round((access.usage.uploads / Math.max(1, access.usage.uploadLimit)) * 100))}%` }} /></div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><ShieldCheck size={18} /></span>
          <div>
            <h2 className="font-display text-xl font-semibold">Organisation details</h2>
            <p className="text-xs text-muted">Who is using the API, and what for. Moderators use this when reviewing uploads.</p>
          </div>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (profile.orgName.trim().length < 2) { toast.error("Enter the school or organisation name."); return; }
            saveProfile.mutate({
              orgName: profile.orgName.trim(),
              orgType: profile.orgType,
              contactName: profile.contactName.trim() || undefined,
              contactPhone: profile.contactPhone.trim() || undefined,
              website: profile.website.trim() || undefined,
              useCase: profile.useCase.trim() || undefined,
            });
          }}
        >
          <Field label="School or organisation"><input className={inputClass} value={profile.orgName} onChange={(event) => setProfile({ ...profile, orgName: event.target.value })} placeholder="e.g. Chichiri Secondary School" maxLength={160} /></Field>
          <Field label="Type">
            <select className={inputClass} value={profile.orgType} onChange={(event) => setProfile({ ...profile, orgType: event.target.value as typeof profile.orgType })}>
              {orgTypes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </Field>
          <Field label="Contact person (optional)"><input className={inputClass} value={profile.contactName} onChange={(event) => setProfile({ ...profile, contactName: event.target.value })} placeholder="e.g. Grace Phiri" maxLength={120} /></Field>
          <Field label="Contact phone (optional)"><input className={inputClass} inputMode="tel" value={profile.contactPhone} onChange={(event) => setProfile({ ...profile, contactPhone: event.target.value })} placeholder="09xxxxxxxx" maxLength={32} /></Field>
          <div className="sm:col-span-2">
            <Field label="Website (optional)"><input className={inputClass} value={profile.website} onChange={(event) => setProfile({ ...profile, website: event.target.value })} placeholder="https://school.mw" maxLength={255} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="What will you build? (optional)" hint="A short note helps with review; it is never shown publicly."><textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={profile.useCase} onChange={(event) => setProfile({ ...profile, useCase: event.target.value })} maxLength={4000} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" className="bg-green text-white hover:bg-green/90" disabled={saveProfile.isPending}>
              {saveProfile.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save details
            </Button>
          </div>
        </form>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl border border-border bg-white p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><KeyRound size={18} /></span>
            <div>
              <h2 className="font-display text-xl font-semibold">API keys</h2>
              <p className="text-xs text-muted">Send a secret key as the Bearer token. Up to 5 active keys.</p>
            </div>
          </div>

          {newKey && (
            <div className="mt-4 rounded-2xl border border-green/30 bg-green/5 p-4">
              <p className="text-xs font-bold text-green">Copy these now — the secret is shown once.</p>
              <div className="mt-3 space-y-2">
                {([["Public key", newKey.publicKey], ["Secret key", newKey.secretKey]] as const).map(([label, value]) => (
                  <div key={label} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</p>
                      <p className="truncate font-mono text-xs text-ink">{value}</p>
                    </div>
                    <Button type="button" size="icon-sm" variant="ghost" onClick={() => copy(label, value)} aria-label={`Copy ${label}`}><Copy size={14} /></Button>
                  </div>
                ))}
              </div>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setNewKey(null)}>I have saved them</Button>
            </div>
          )}

          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              createKey.mutate({ label: keyLabel.trim() || "Default key" });
            }}
          >
            <input className={`${inputClass} mt-0 flex-1`} value={keyLabel} onChange={(event) => setKeyLabel(event.target.value)} placeholder="Key name, e.g. Library sync" maxLength={120} />
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={!allowed || createKey.isPending}>
              {createKey.isPending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Create key
            </Button>
          </form>
          {!allowed && <p className="mt-2 text-[11px] text-muted">Activate the developer plan to create keys.</p>}

          <div className="mt-4">
            {access?.keys.length ? access.keys.map((key) => (
              <div key={key.id} className="flex flex-col gap-2 border-t border-border py-3 first:border-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {key.label}
                    {key.revokedAt && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase text-red-600">Revoked</span>}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted">{key.publicId} · ••••{key.lastFour}</p>
                  <p className="text-[11px] text-muted">Created {formatMoneyDate(key.createdAt)}{key.lastUsedAt ? ` · last used ${formatMoneyDate(key.lastUsedAt)}` : " · never used"}</p>
                </div>
                {!key.revokedAt && (
                  <Button size="sm" variant="ghost" onClick={() => setPendingKeyId(key.id)} disabled={revokeKey.isPending}>
                    <Trash2 size={13} /> Revoke
                  </Button>
                )}
              </div>
            )) : <p className="text-sm text-muted">No keys yet. Create one to start calling the API.</p>}
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-white p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><Webhook size={18} /></span>
            <div>
              <h2 className="font-display text-xl font-semibold">Webhooks</h2>
              <p className="text-xs text-muted">We sign every call with your secret. Retries run for up to 6 hours.</p>
            </div>
          </div>

          {newHookSecret && (
            <div className="mt-4 rounded-2xl border border-green/30 bg-green/5 p-4">
              <p className="text-xs font-bold text-green">Signing secret — copy it now.</p>
              <div className="mt-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                <p className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{newHookSecret}</p>
                <Button type="button" size="icon-sm" variant="ghost" onClick={() => copy("Signing secret", newHookSecret)} aria-label="Copy signing secret"><Copy size={14} /></Button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-muted">The header is <span className="font-mono">X-Mabuku-Signature: sha256=…</span> over <span className="font-mono">timestamp.body</span>.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setNewHookSecret(null)}>I have saved it</Button>
            </div>
          )}

          <form
            className="mt-4 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              createWebhook.mutate({ url: hookUrl.trim(), events: hookEvents as ("item.published" | "item.updated" | "item.removed" | "upload.received" | "upload.published")[] });
            }}
          >
            <input className={`${inputClass} mt-0`} value={hookUrl} onChange={(event) => setHookUrl(event.target.value)} placeholder="https://your-system.mw/hooks/mabuku" maxLength={500} />
            <div className="grid gap-1.5 sm:grid-cols-2">
              {Object.entries(developerEventLabels).map(([event, label]) => (
                <label key={event} className="flex items-center gap-2 rounded-lg bg-paper px-2.5 py-2 text-xs text-ink">
                  <input type="checkbox" checked={hookEvents.includes(event)} onChange={(input) => toggleEvent(event, input.target.checked)} />
                  {label}
                </label>
              ))}
            </div>
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={!allowed || !hookUrl.trim() || hookEvents.length === 0 || createWebhook.isPending}>
              {createWebhook.isPending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add webhook
            </Button>
          </form>
          {!allowed && <p className="mt-2 text-[11px] text-muted">Activate the developer plan to add webhooks.</p>}

          <div className="mt-4">
            {access?.webhooks.length ? access.webhooks.map((hook) => (
              <div key={hook.id} className="border-t border-border py-3 first:border-0 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-ink">{hook.url}</p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{hook.events.map((event) => developerEventLabels[event] ?? event).join(" · ")} · secret ••••{hook.secretLastFour}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${hook.active ? "bg-green/10 text-green" : "bg-yellow/20 text-[#8a6517]"}`}>{hook.active ? "Active" : "Paused"}</span>
                    <Button size="sm" variant="ghost" onClick={() => updateWebhook.mutate({ id: hook.id, active: !hook.active })} disabled={updateWebhook.isPending}>{hook.active ? "Pause" : "Resume"}</Button>
                    <Button size="icon-sm" variant="ghost" onClick={() => setPendingHookId(hook.id)} aria-label="Remove webhook" disabled={removeWebhook.isPending}><Trash2 size={14} /></Button>
                  </div>
                </div>
              </div>
            )) : <p className="text-sm text-muted">No webhooks yet. Add one to be told when the catalog changes.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold">Recent deliveries</h2>
            <p className="mt-1 text-xs text-muted">The last 10 webhook calls we sent to your systems.</p>
          </div>
          <Button asChild variant="outline" size="sm"><Link href="/developers">API reference</Link></Button>
        </div>
        {access?.deliveries.length ? (
          <div className="mt-4 divide-y divide-border">
            {access.deliveries.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{developerEventLabels[row.event] ?? row.event}</p>
                  <p className="truncate text-[11px] text-muted">{row.url ?? "Webhook removed"} · attempt {row.attempts}{row.responseStatus ? ` · HTTP ${row.responseStatus}` : ""}{row.lastError ? ` · ${row.lastError}` : ""}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${row.status === "delivered" ? "bg-green/10 text-green" : row.status === "failed" ? "bg-red-50 text-red-600" : "bg-yellow/20 text-[#8a6517]"}`}>{row.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">No deliveries yet. They appear here after the catalog changes.</p>
        )}
      </section>
      <ConfirmDialog
        open={pendingKeyId !== null}
        title="Revoke this API key?"
        description="Apps using this key will stop working immediately. This cannot be undone."
        confirmLabel="Yes, revoke"
        danger
        pending={revokeKey.isPending}
        onConfirm={() => {
          if (pendingKeyId !== null) revokeKey.mutate({ id: pendingKeyId }, { onSettled: () => setPendingKeyId(null) });
        }}
        onClose={() => { if (!revokeKey.isPending) setPendingKeyId(null); }}
      />
      <ConfirmDialog
        open={pendingHookId !== null}
        title="Remove this webhook?"
        description="Find Mabuku will stop sending catalog events to that URL."
        confirmLabel="Yes, remove"
        danger
        pending={removeWebhook.isPending}
        onConfirm={() => {
          if (pendingHookId !== null) removeWebhook.mutate({ id: pendingHookId }, { onSettled: () => setPendingHookId(null) });
        }}
        onClose={() => { if (!removeWebhook.isPending) setPendingHookId(null); }}
      />
    </div>
  );
}
