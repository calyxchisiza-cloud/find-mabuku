import { useState } from "react";
import { Download, Eye, Globe, Laptop, Loader2, Ban, ShieldOff, Smartphone, Tablet, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ModalShell } from "@/components/library/ModalShell";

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

const blockKindLabels: Record<"user" | "device" | "ip", string> = {
  user: "Account",
  device: "Device",
  ip: "IP address",
};

function DeviceActivity({ userId, deviceId }: { userId: number; deviceId: string }) {
  const activity = trpc.admin.devices.activity.useQuery({ userId, deviceId, limit: 50 }, { retry: false });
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
        </div>
      ))}
    </div>
  );
}

export function UserDevicesPanel({ userId, userName, onClose }: { userId: number; userName: string; onClose: () => void }) {
  const [openDevice, setOpenDevice] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const utils = trpc.useUtils();
  const devices = trpc.admin.devices.list.useQuery({ userId }, { retry: false });
  const blocks = trpc.admin.devices.blocks.useQuery(undefined, { retry: false });

  const blockedDevices = new Set((blocks.data ?? []).filter((block) => block.kind === "device").map((block) => block.value));
  const blockedIps = new Set((blocks.data ?? []).filter((block) => block.kind === "ip").map((block) => block.value));

  const blockAccess = trpc.admin.devices.block.useMutation({
    onSuccess: () => {
      toast.success("Blocked. New requests are refused within about a minute.");
      setReason("");
      void devices.refetch();
      void blocks.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <ModalShell onClose={onClose} labelledBy="devices-title" maxWidth="max-w-3xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="devices-title" className="font-display text-2xl font-semibold text-ink">Devices and activity</h2>
          <p className="mt-1 text-sm leading-6 text-muted">{userName} · {devices.data?.length ?? 0} device{devices.data?.length === 1 ? "" : "s"} seen. Browse a device to see exactly what it viewed and downloaded.</p>
        </div>
      </div>

      <label className="field-label mt-4">Reason for a block (optional)
        <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. bulk downloading the whole library" maxLength={250} />
      </label>

      <div className="mt-4 space-y-3">
        {devices.isLoading && <div className="flex items-center gap-2 py-6 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading devices…</div>}
        {!devices.isLoading && (devices.data?.length ?? 0) === 0 && (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">This account has not opened the site from a tracked device yet. Devices appear the next time they sign in or open a book.</p>
        )}
        {devices.data?.map((device) => {
          const lastIp = device.lastIp ?? device.firstIp ?? "";
          const deviceBlocked = blockedDevices.has(device.deviceId);
          const ipBlocked = Boolean(lastIp) && blockedIps.has(lastIp);
          const expanded = openDevice === device.deviceId;
          return (
            <section key={device.id} className="rounded-2xl border border-border bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="app-kpi-icon shrink-0"><DeviceIcon type={device.deviceType} /></span>
                  <div>
                    <p className="font-semibold text-ink">{device.label ?? "Unknown device"}</p>
                    <p className="text-xs text-muted">{device.browser ?? "Browser"} · {device.os ?? "Unknown OS"} · {device.eventCount} view{device.eventCount === 1 ? "" : "s"}/download{device.eventCount === 1 ? "" : "s"}</p>
                    <p className="mt-1 text-xs text-muted">IP {lastIp || "not recorded"} · last active {formatMoment(device.lastSeen)} · first seen {formatMoment(device.firstSeen)}</p>
                    {deviceBlocked && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600"><Ban size={11} /> Device blocked</span>}
                    {ipBlocked && <span className="ml-1 mt-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600"><ShieldOff size={11} /> IP blocked</span>}
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                  <Button size="sm" variant="outline" onClick={() => setOpenDevice(expanded ? null : device.deviceId)}>{expanded ? "Hide activity" : <><Eye size={13} /> Activity</>}</Button>
                  {!deviceBlocked && <Button size="sm" variant="ghost" disabled={blockAccess.isPending} onClick={() => blockAccess.mutate({ kind: "device", value: device.deviceId, reason: reason || undefined })}><Ban size={13} className="text-red-600" /> Block device</Button>}
                  {lastIp && !ipBlocked && <Button size="sm" variant="ghost" disabled={blockAccess.isPending} onClick={() => blockAccess.mutate({ kind: "ip", value: lastIp, reason: reason || undefined })}><ShieldOff size={13} className="text-red-600" /> Block IP</Button>}
                </div>
              </div>
              <p className="mt-2 break-all font-mono text-[10px] text-muted">device id: {device.deviceId}</p>
              {expanded && <DeviceActivity userId={userId} deviceId={device.deviceId} />}
            </section>
          );
        })}
      </div>

      <div className="mt-5 flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </ModalShell>
  );
}

export function BlockedAccessPanel() {
  const [kind, setKind] = useState<"ip" | "device" | "user">("ip");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const blocks = trpc.admin.devices.blocks.useQuery(undefined, { retry: false });

  const addBlock = trpc.admin.devices.block.useMutation({
    onSuccess: () => {
      toast.success("Block saved. It applies to new requests within about a minute.");
      setValue("");
      setReason("");
      void blocks.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const removeBlock = trpc.admin.devices.unblock.useMutation({
    onSuccess: () => { toast.success("Block removed"); void blocks.refetch(); },
    onError: (error) => toast.error(error.message),
  });

  return (
    <section className="app-panel mt-4">
      <div className="flex items-start gap-3">
        <span className="app-kpi-icon shrink-0"><Ban size={18} /></span>
        <div>
          <p className="app-panel-title">Blocked access</p>
          <p className="mt-1 text-sm leading-6 text-muted">Block a device, an IP address or an account when the activity looks wrong. Admin accounts are never blocked, so you cannot lock yourself out. Blocks on files already cached by the CDN take effect when that cache expires (about an hour at most).</p>
        </div>
      </div>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[160px_1fr_1.4fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          addBlock.mutate({ kind, value: value.trim(), reason: reason.trim() || undefined });
        }}
      >
        <label className="field-label">Block a
          <select value={kind} onChange={(event) => setKind(event.target.value as "ip" | "device" | "user")}>
            <option value="ip">IP address</option>
            <option value="device">Device</option>
            <option value="user">Account id</option>
          </select>
        </label>
        <label className="field-label">{kind === "user" ? "Account id" : kind === "device" ? "Device id" : "IP address"}
          <input required value={value} onChange={(event) => setValue(event.target.value)} placeholder={kind === "user" ? "e.g. 12" : kind === "device" ? "device id from the list above" : "e.g. 102.65.14.7"} maxLength={64} />
        </label>
        <label className="field-label">Reason (optional)
          <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. scraping every paper" maxLength={250} />
        </label>
        <div className="flex items-end"><Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90 xl:w-auto" disabled={addBlock.isPending}>{addBlock.isPending ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />} Block</Button></div>
      </form>

      <div className="mt-4 divide-y divide-border rounded-xl border border-border">
        {blocks.data?.map((block) => (
          <div key={block.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{blockKindLabels[block.kind]}: <span className="font-mono text-xs">{block.value}</span></p>
              <p className="truncate text-xs text-muted">{block.reason || "No reason given"} · blocked by {block.creatorName ?? block.creatorEmail ?? "an admin"} · {formatMoment(block.createdAt)}</p>
            </div>
            <Button size="sm" variant="ghost" disabled={removeBlock.isPending} onClick={() => removeBlock.mutate({ id: block.id })}><Trash2 size={14} className="text-red-600" /> Unblock</Button>
          </div>
        ))}
        {!blocks.isLoading && (blocks.data?.length ?? 0) === 0 && <p className="px-4 py-8 text-center text-sm text-muted">Nothing is blocked right now.</p>}
      </div>
    </section>
  );
}
