import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type DailyPoint = { day: string; label: string; views: number; downloads: number };

export function ActivityChart({ data, height = 250 }: { data: DailyPoint[]; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 6, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#23483a" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#23483a" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="downloadsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c3922f" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#c3922f" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e9e4d7" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b756b" }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tick={{ fontSize: 11, fill: "#6b756b" }} tickLine={false} axisLine={false} allowDecimals={false} width={34} />
          <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e4ddcd", fontSize: 12, boxShadow: "0 10px 30px rgba(23,32,29,.08)" }} />
          <Area type="monotone" dataKey="views" name="Views" stroke="#23483a" strokeWidth={2.2} fill="url(#viewsFill)" />
          <Area type="monotone" dataKey="downloads" name="Downloads" stroke="#c3922f" strokeWidth={2.2} fill="url(#downloadsFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChartLegend() {
  return (
    <div className="flex items-center gap-4 text-[11px] font-semibold text-muted">
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-green" /> Views</span>
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#c3922f]" /> Downloads</span>
    </div>
  );
}
