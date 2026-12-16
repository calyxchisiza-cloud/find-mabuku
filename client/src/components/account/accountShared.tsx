

export const momoOperators = [
  { id: "airtel", label: "Airtel Money" },
  { id: "tnm", label: "TNM Mpamba" },
] as const;

export function mwk(amount: number) {
  return `MK ${amount.toLocaleString("en-US")}`;
}

export function formatMoneyDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export const kindLabels: Record<string, string> = {
  topup: "Wallet top-up",
  purchase: "Book purchase",
  sale: "Sale earning",
  withdrawal: "Withdrawal",
  withdrawal_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green";
