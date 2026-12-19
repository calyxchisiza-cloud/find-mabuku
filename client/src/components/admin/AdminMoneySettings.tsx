import { useEffect, useState } from "react";
import { Ban, Loader2, RefreshCw, TicketPercent, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { trpc } from "@/lib/trpc";
import { formatDate, mwk } from "@/components/admin/adminFormat";

export const blankDiscount = {
  code: "",
  kind: "percent" as "percent" | "fixed",
  value: "20",
  appliesTo: "all" as "all" | "subscription" | "marketplace",
  minSpendMwk: "0",
  maxUses: "",
  maxUsesPerUser: "1",
  startsAt: "",
  expiresAt: "",
  note: "",
};

export function AdminDiscountsPanel() {
  const utils = trpc.useUtils();
  const list = trpc.admin.discounts.list.useQuery();
  const [form, setForm] = useState(blankDiscount);
  const [pendingCodeId, setPendingCodeId] = useState<number | null>(null);
  const create = trpc.admin.discounts.create.useMutation({
    onSuccess: () => { toast.success("Discount code created"); setForm(blankDiscount); void list.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const setActive = trpc.admin.discounts.setActive.useMutation({
    onSuccess: (_result, variables) => { toast.success(variables.active ? "Code turned on" : "Code turned off"); void list.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const remove = trpc.admin.discounts.remove.useMutation({
    onMutate: async ({ id }) => {
      await utils.admin.discounts.list.cancel();
      const previous = utils.admin.discounts.list.getData();
      utils.admin.discounts.list.setData(undefined, (current) => current ? { ...current, codes: current.codes.filter((row) => row.id !== id) } : current);
      return { previous };
    },
    onSuccess: () => { toast.success("Code deleted"); void list.refetch(); },
    onError: (error, _input, context) => {
      if (context?.previous) utils.admin.discounts.list.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });

  const codes = list.data?.codes ?? [];
  const redemptions = list.data?.redemptions ?? [];

  return (
    <section className="app-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="app-panel-title">Discount codes</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Percent or fixed off, on plans, book purchases or both. Codes can expire, cap total uses, and default to one use per person. Zero-price results activate immediately without a mobile-money charge.</p>
        </div>
        <span className="shrink-0 rounded-full bg-green/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-green">{codes.filter((row) => row.active).length} active</span>
      </div>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(form.value);
          if (form.code.trim().length < 3) { toast.error("Codes need at least 3 letters or numbers."); return; }
          if (!Number.isFinite(value) || value < 1) { toast.error("Enter the discount amount."); return; }
          create.mutate({
            code: form.code.trim(),
            kind: form.kind,
            value: Math.round(value),
            appliesTo: form.appliesTo,
            minSpendMwk: Math.max(0, Number(form.minSpendMwk) || 0),
            maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
            maxUsesPerUser: Math.max(1, Number(form.maxUsesPerUser) || 1),
            startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
            expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
            note: form.note.trim() || null,
          });
        }}
      >
        <label className="field-label">Code<input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} placeholder="TERM3" maxLength={32} /></label>
        <label className="field-label">Type
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as typeof form.kind })}>
            <option value="percent">Percent off</option>
            <option value="fixed">Fixed amount off</option>
          </select>
        </label>
        <label className="field-label">{form.kind === "percent" ? "Percent (1–100)" : "Amount (MK)"}<input type="number" min={1} max={form.kind === "percent" ? 100 : undefined} value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} /></label>
        <label className="field-label">Applies to
          <select value={form.appliesTo} onChange={(event) => setForm({ ...form, appliesTo: event.target.value as typeof form.appliesTo })}>
            <option value="all">Plans &amp; books</option>
            <option value="subscription">Plans only</option>
            <option value="marketplace">Books for sale only</option>
          </select>
        </label>
        <label className="field-label">Minimum spend (MK)<input type="number" min={0} value={form.minSpendMwk} onChange={(event) => setForm({ ...form, minSpendMwk: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Total uses <span className="font-normal text-muted">(blank = unlimited)</span><input type="number" min={1} value={form.maxUses} onChange={(event) => setForm({ ...form, maxUses: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Uses per person<input type="number" min={1} max={100} value={form.maxUsesPerUser} onChange={(event) => setForm({ ...form, maxUsesPerUser: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Note <span className="font-normal text-muted">(optional)</span><input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Term 3 campaign" maxLength={255} /></label>
        <label className="field-label">Starts <span className="font-normal text-muted">(optional)</span><input type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /></label>
        <label className="field-label">Expires <span className="font-normal text-muted">(optional)</span><input type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label>
        <div className="flex items-end xl:col-span-2">
          <Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90" disabled={create.isPending}>
            {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <TicketPercent size={15} />} Create code
          </Button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto">
        <table className="app-table">
          <thead><tr><th>Code</th><th>Discount</th><th>Applies to</th><th>Used</th><th>Ends</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>
            {codes.map((row) => {
              const expired = Boolean(row.expiresAt && new Date(row.expiresAt).getTime() < Date.now());
              const status = expired ? "Expired" : row.active ? "Active" : "Off";
              const statusStyle = expired ? "bg-red-50 text-red-600" : row.active ? "bg-green/10 text-green" : "bg-paper text-muted";
              return (
                <tr key={row.id}>
                  <td><p className="font-mono font-semibold text-ink">{row.code}</p>{row.note && <p className="text-xs text-muted">{row.note}</p>}</td>
                  <td className="text-sm text-ink">{row.kind === "percent" ? `${row.value}% off` : `${mwk(row.value)} off`}{row.minSpendMwk > 0 && <span className="block text-xs text-muted">min {mwk(row.minSpendMwk)}</span>}</td>
                  <td className="text-sm capitalize text-muted">{row.appliesTo === "all" ? "Plans & books" : row.appliesTo}</td>
                  <td className="text-sm text-ink">{row.usedCount}{row.maxUses ? ` / ${row.maxUses}` : ""}<span className="block text-xs text-muted">{row.maxUsesPerUser} per person</span></td>
                  <td className="text-sm text-muted">{row.expiresAt ? formatDate(row.expiresAt) : "No end"}</td>
                  <td><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyle}`}>{status}</span></td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setActive.mutate({ id: row.id, active: !row.active })} disabled={setActive.isPending}>{row.active ? "Turn off" : "Turn on"}</Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${row.code}`} onClick={() => setPendingCodeId(row.id)} disabled={remove.isPending}><Trash2 size={14} /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.isLoading && <p className="py-8 text-center text-sm text-muted"><Loader2 className="mx-auto animate-spin" /></p>}
        {!list.isLoading && codes.length === 0 && <p className="py-8 text-center text-sm text-muted">No discount codes yet.</p>}
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <p className="app-panel-title">Recent redemptions</p>
        <div className="mt-2">
          {redemptions.length ? redemptions.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{row.code ?? "Removed code"} <span className="font-normal text-muted">· {row.userName ?? row.userEmail ?? "Learner"}</span></p>
                <p className="text-xs capitalize text-muted">{row.purpose} · {formatDate(row.createdAt)}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold text-green">−{mwk(row.amountOffMwk)}</p>
            </div>
          )) : <p className="py-4 text-sm text-muted">No one has redeemed a code yet.</p>}
        </div>
      </div>
      <ConfirmDialog
        open={pendingCodeId !== null}
        title="Delete this discount code?"
        description="Learners will no longer be able to use it. This cannot be undone."
        confirmLabel="Yes, delete"
        danger
        pending={remove.isPending}
        onConfirm={() => {
          if (pendingCodeId !== null) remove.mutate({ id: pendingCodeId }, { onSettled: () => setPendingCodeId(null) });
        }}
        onClose={() => { if (!remove.isPending) setPendingCodeId(null); }}
      />
    </section>
  );
}

export function AdminDevelopersPanel() {
  const settings = trpc.admin.settings.get.useQuery();
  const list = trpc.admin.developers.list.useQuery();
  const [pendingStatus, setPendingStatus] = useState<{ userId: number; status: "suspended" | "active"; name: string } | null>(null);
  const setStatus = trpc.admin.developers.setStatus.useMutation({
    onSuccess: (_result, variables) => {
      toast.success(variables.status === "suspended" ? "Developer account suspended" : "Developer account reactivated");
      void list.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const rows = list.data ?? [];

  return (
    <section className="app-panel overflow-x-auto p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div>
          <p className="app-panel-title">Registered institutions</p>
          <p className="mt-1 text-xs text-muted">Developer plan is {mwk(settings.data?.plans.developer ?? 15000)} per 30 days. Suspending blocks API keys and webhooks immediately.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void list.refetch()} disabled={list.isFetching}>{list.isFetching ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh</Button>
      </div>
      <table className="app-table mt-2">
        <thead><tr><th>Organisation</th><th>Contact</th><th>Plan</th><th>Keys</th><th>API this month</th><th>Status</th><th className="text-right">Action</th></tr></thead>
        <tbody>
          {rows.map((row) => {
            const activePlan = row.plan === "developer" && Boolean(row.currentPeriodEnd && new Date(row.currentPeriodEnd).getTime() > Date.now());
            return (
              <tr key={row.account.id}>
                <td><p className="font-semibold text-ink">{row.account.orgName}</p><p className="text-xs capitalize text-muted">{row.account.orgType}{row.account.website ? ` · ${row.account.website}` : ""}</p></td>
                <td className="text-sm text-muted"><p className="text-ink">{row.userName ?? "Learner"}</p><p className="text-xs">{row.userEmail ?? "No email"}</p>{row.account.contactPhone && <p className="text-xs">{row.account.contactPhone}</p>}</td>
                <td>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${activePlan ? "bg-green/10 text-green" : "bg-paper text-muted"}`}>{activePlan ? "Developer" : "No plan"}</span>
                  {row.currentPeriodEnd && <p className="mt-1 text-xs text-muted">Ends {formatDate(row.currentPeriodEnd)}</p>}
                </td>
                <td className="text-sm font-semibold text-ink">{row.activeKeys}</td>
                <td className="text-sm font-semibold text-ink">{row.requestsThisMonth.toLocaleString()}</td>
                <td><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${row.account.status === "active" ? "bg-green/10 text-green" : "bg-red-50 text-red-600"}`}>{row.account.status}</span></td>
                <td>
                  <div className="flex justify-end">
                    <Button size="sm" variant="ghost" disabled={setStatus.isPending} onClick={() => setPendingStatus({ userId: row.account.userId, status: row.account.status === "active" ? "suspended" : "active", name: row.account.orgName })}>
                      {row.account.status === "active" ? <><Ban size={14} /> Suspend</> : <><UserCheck size={14} /> Activate</>}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.isLoading && <p className="px-5 py-10 text-center text-sm text-muted"><Loader2 className="mx-auto animate-spin" /></p>}
      {!list.isLoading && rows.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No developer accounts yet. Learners who save organisation details appear here.</p>}
      <ConfirmDialog
        open={pendingStatus !== null}
        title={pendingStatus?.status === "suspended" ? "Suspend this developer account?" : "Reactivate this developer account?"}
        description={pendingStatus?.status === "suspended" ? `${pendingStatus.name} will lose API keys and webhooks until you activate it again.` : `${pendingStatus?.name ?? "This organisation"} will be able to use API keys and webhooks again.`}
        confirmLabel={pendingStatus?.status === "suspended" ? "Yes, suspend" : "Yes, activate"}
        danger={pendingStatus?.status === "suspended"}
        pending={setStatus.isPending}
        onConfirm={() => {
          if (pendingStatus) setStatus.mutate({ userId: pendingStatus.userId, status: pendingStatus.status }, { onSettled: () => setPendingStatus(null) });
        }}
        onClose={() => { if (!setStatus.isPending) setPendingStatus(null); }}
      />
    </section>
  );
}

export function PlanPricesPanel() {
  const utils = trpc.useUtils();
  const settings = trpc.admin.settings.get.useQuery();
  const [plus, setPlus] = useState("");
  const [developer, setDeveloper] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!settings.data || loaded) return;
    setPlus(String(settings.data.plans.plus));
    setDeveloper(String(settings.data.plans.developer));
    setLoaded(true);
  }, [settings.data, loaded]);
  const save = trpc.admin.settings.setPlans.useMutation({
    onSuccess: (result) => {
      toast.success(`Plan prices saved: Plus ${mwk(result.plus)}, developer ${mwk(result.developer)}`);
      void settings.refetch();
      void utils.subscription.plans.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="app-panel-title">Plan prices</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Both plans renew every 30 days. The developer plan includes API keys, catalog sync, uploads and webhooks. Prices update the landing page, dashboard and API quotes immediately.</p>
        </div>
        <span className="shrink-0 rounded-full bg-green/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-green">Live pricing</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
        <label className="field-label">Mabuku Plus (MK)<input type="number" min={500} max={200000} value={plus} onChange={(event) => setPlus(event.target.value.replace(/[^\d]/g, ""))} /></label>
        <label className="field-label">Developer &amp; institution (MK)<input type="number" min={500} max={200000} value={developer} onChange={(event) => setDeveloper(event.target.value.replace(/[^\d]/g, ""))} /></label>
        <div className="flex items-end">
          <Button
            className="h-11 w-full bg-green text-white hover:bg-green/90"
            onClick={() => {
              const plusValue = Number(plus);
              const developerValue = Number(developer);
              if (!Number.isFinite(plusValue) || plusValue < 500 || !Number.isFinite(developerValue) || developerValue < 500) {
                toast.error("Prices must be at least MK 500.");
                return;
              }
              save.mutate({ plus: Math.round(plusValue), developer: Math.round(developerValue) });
            }}
            disabled={save.isPending || !plus || !developer}
          >
            {save.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save plan prices
          </Button>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-muted">Prices are clamped between MK 500 and MK 200,000. Changing a price never changes a payment that is already in progress.</p>
    </>
  );
}
