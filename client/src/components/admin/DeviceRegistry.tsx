import { useMemo, useState } from "react";
import { Ban, Download, Eye, Globe, Laptop, Loader2, MonitorSmartphone, RefreshCw, Search, ShieldOff, Smartphone, Tablet, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { BlockedAccessPanel } from "./DevicesPanel";

function formatMoment(value: Date | string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function DeviceIcon({ type }: { type: string | null }) {
  if (type === "phone") return <Smartphone size={17} />;
  if (type === "tablet") return <Tablet size={17} />;
  if (type === "laptop") return <Laptop size={17} />;
  return <Globe size={17} />;
}

function DeviceActivity({ deviceId }: { deviceId: string }) {
  const activity = trpc.admin.devices.deviceActivity.useQuery({ deviceId, limit: 60 }, { retry: false });
  if (activity.isLoading) {
    return <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted"><Loader2 size={14} className="animate-spin" /> Loading activity…</div>;
  }
  if (!activity.data?.length) {
    return <p className="px-3 py-4 text-sm text-muted">No reading or download activity recorded from this device yet.</p>;
  }
  return (
    <div className="mt-2 divide-y divide-border rounded-xl border border-border bg-paper/60">
      {activity.data.map((row) => (
        <div key={row.id} className="flex items-start gap-3 px-3 py-2.5">
          <span className={`mt-0.5 shrink-0 ${row.kind === "download" ? "text-green" : "text-muted"}`}>
            {row.kind === "download" ? <Download size={15} /> : <Eye size={15} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{row.title}</p>
            <p className="text-xs text-muted">
              {row.kind === "download" ? "Downloaded" : "Viewed"} · {row.itemType === "paper" ? "Past paper" : "Book"} #{row.itemId} · {formatMoment(row.createdAt)}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
            {row.accountEmail ?? row.accountName ?? (row.accountId ? `Account #${row.accountId}` : "Guest")}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DeviceRegistryPanel() {
  const [search, setSearch] = useState("");
  const [openDevice, setOpenDevice] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const utils = trpc.useUtils();
  const devices = trpc.admin.devices.all.useQuery(undefined, {
    retry: false,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const blocks = trpc.admin.devices.blocks.useQuery(undefined, { retry: false, refetchInterval: 30_000 });

  const blockedDevices = new Set((blocks.data ?? []).filter((block) => block.kind === "device").map((block) => block.value));
  const blockedIps = new Set((blocks.data ?? []).filter((block) => block.kind === "ip").map((block) => block.value));

  const blockAccess = trpc.admin.devices.block.useMutation({
    onSuccess: () => {
      toast.success("Blocked. New requests are refused within about a minute.");
      setReason("");
      void devices.refetch();
      void blocks.refetch();
    },
    onError: (error) => toast.error(error.message),
  });

  const list = devices.data ?? [];
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return list;
    return list.filter((device) =>
      [
        device.label,
        device.browser,
        device.os,
        device.lastIp,
        device.firstIp,
        device.deviceId,
        ...device.accounts.flatMap((account) => [account.name, account.email]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [list, search]);

  const guestOnly = list.filter((device) => device.accounts.length === 0).length;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const activeToday = list.filter((device) => new Date(device.lastSeen).getTime() >= startOfToday.getTime()).length;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="app-kpi"><span className="app-kpi-icon"><MonitorSmartphone size={18} /></span><div><p className="app-kpi-value">{list.length}</p><p className="app-kpi-label">Devices seen</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><Eye size={18} /></span><div><p className="app-kpi-value">{activeToday}</p><p className="app-kpi-label">Active today</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><Users size={18} /></span><div><p className="app-kpi-value">{list.length - guestOnly}</p><p className="app-kpi-label">Used by an account</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><UserRound size={18} /></span><div><p className="app-kpi-value">{guestOnly}</p><p className="app-kpi-label">Guest only</p></div></div>
      </div>

      <p className="mt-3 rounded-xl border border-border bg-paper/60 px-4 py-3 text-xs leading-5 text-muted">
        Device tracking began on 9 December 2026. Visits from before that date have no device attached, so an account used only back then can show zero devices in the Users tab until it next opens the site — its next visit fills it in, and its earlier visit dates stay visible in the account's devices panel. Guest devices appear here as soon as they open a book or use the catalogue.
      </p>

      <section className="app-panel mt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="field-label flex-1">Find a device
            <span className="relative block">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Email, IP address, phone, browser or device id" className="pl-9" />
            </span>
          </label>
          <Button variant="outline" onClick={() => void devices.refetch()} disabled={devices.isFetching}>
            {devices.isFetching ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh
          </Button>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green" />
            </span>
            Live · updates every 15s
          </span>
        </div>
        <label className="field-label mt-3">Reason for a block (optional)
          <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. bulk downloading the whole library" maxLength={250} />
        </label>

        <div className="mt-4 space-y-3">
          {devices.isLoading && <div className="flex items-center gap-2 py-6 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading devices…</div>}
          {!devices.isLoading && list.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">No devices recorded yet. They appear here as soon as anyone — signed in or as a guest — opens the site.</p>
          )}
          {!devices.isLoading && list.length > 0 && filtered.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">No device matches “{search}”.</p>
          )}
          {filtered.map((device) => {
            const lastIp = device.lastIp ?? device.firstIp ?? "";
            const deviceBlocked = blockedDevices.has(device.deviceId);
            const ipBlocked = Boolean(lastIp) && blockedIps.has(lastIp);
            const expanded = openDevice === device.deviceId;
            return (
              <section key={device.deviceId} className="rounded-2xl border border-border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="app-kpi-icon shrink-0"><DeviceIcon type={device.deviceType} /></span>
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{device.label ?? "Unknown device"}</p>
                      <p className="text-xs text-muted">{device.browser ?? "Browser"} · {device.os ?? "Unknown OS"} · {device.eventCount} view{device.eventCount === 1 ? "" : "s"}/download{device.eventCount === 1 ? "" : "s"}</p>
                      <p className="mt-1 text-xs text-muted">IP {lastIp || "not recorded"} · last active {formatMoment(device.lastSeen)} · first seen {formatMoment(device.firstSeen)}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {device.accounts.length === 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-yellow/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8b641c]"><UserRound size={11} /> Guest — not registered</span>
                        ) : (
                          device.accounts.map((account) => (
                            <span key={account.id} className="inline-flex items-center gap-1 rounded-full bg-green/10 px-2 py-0.5 text-[10px] font-semibold text-green">
                              {account.email ?? account.name ?? `Account #${account.id}`}
                            </span>
                          ))
                        )}
                        {device.accounts.length > 0 && device.guestEvents > 0 && (
                          <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] text-muted">{device.guestEvents} guest action{device.guestEvents === 1 ? "" : "s"} on this device</span>
                        )}
                        {deviceBlocked && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600"><Ban size={11} /> Device blocked</span>}
                        {ipBlocked && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600"><ShieldOff size={11} /> IP blocked</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => setOpenDevice(expanded ? null : device.deviceId)}>{expanded ? "Hide activity" : <><Eye size={13} /> Activity</>}</Button>
                    {!deviceBlocked && <Button size="sm" variant="ghost" disabled={blockAccess.isPending} onClick={() => blockAccess.mutate({ kind: "device", value: device.deviceId, reason: reason || undefined })}><Ban size={13} className="text-red-600" /> Block device</Button>}
                    {lastIp && !ipBlocked && <Button size="sm" variant="ghost" disabled={blockAccess.isPending} onClick={() => blockAccess.mutate({ kind: "ip", value: lastIp, reason: reason || undefined })}><ShieldOff size={13} className="text-red-600" /> Block IP</Button>}
                  </div>
                </div>
                <p className="mt-2 break-all font-mono text-[10px] text-muted">device id: {device.deviceId}</p>
                {expanded && <DeviceActivity deviceId={device.deviceId} />}
              </section>
            );
          })}
        </div>
      </section>

      <BlockedAccessPanel />
    </div>
  );
}
