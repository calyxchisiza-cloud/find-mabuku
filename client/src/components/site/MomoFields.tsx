import { useEffect, useState } from "react";

export type MomoOperator = "airtel" | "tnm";

export const momoOperators: { id: MomoOperator; label: string; hint: string }[] = [
  { id: "airtel", label: "Airtel Money", hint: "Airtel SIM" },
  { id: "tnm", label: "TNM Mpamba", hint: "TNM SIM" },
];

const PREFS_KEY = "mabuku.momo.v1";

type MomoPrefs = { operator: MomoOperator; phone: string };

function readPrefs(): MomoPrefs {
  if (typeof window === "undefined") return { operator: "airtel", phone: "" };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { operator: "airtel", phone: "" };
    const parsed = JSON.parse(raw) as Partial<MomoPrefs>;
    return {
      operator: parsed.operator === "tnm" ? "tnm" : "airtel",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
    };
  } catch {
    return { operator: "airtel", phone: "" };
  }
}

/** Malawi convention: 088… is TNM, 099… is Airtel. Returns null when unclear. */
export function inferMomoOperator(phone: string): MomoOperator | null {
  const digits = phone.replace(/\D/g, "").replace(/^265/, "").replace(/^0+/, "");
  if (digits.startsWith("88")) return "tnm";
  if (digits.startsWith("99")) return "airtel";
  return null;
}

export function useMomoPrefs() {
  const [prefs, setPrefs] = useState<MomoPrefs>({ operator: "airtel", phone: "" });

  useEffect(() => {
    setPrefs(readPrefs());
  }, []);

  function remember(next: MomoPrefs) {
    if (next.phone.trim().length < 9) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ operator: next.operator, phone: next.phone.trim() }));
    } catch {
      // Storage can be blocked in private mode; the form still works.
    }
  }

  function setPhone(phone: string) {
    setPrefs((current) => {
      const inferred = inferMomoOperator(phone);
      return {
        phone,
        operator: inferred ?? current.operator,
      };
    });
  }

  return {
    ...prefs,
    setOperator: (operator: MomoOperator) => setPrefs((current) => ({ ...current, operator })),
    setPhone,
    remember,
  };
}

export function OperatorToggle({ value, onChange }: { value: MomoOperator; onChange: (next: MomoOperator) => void }) {
  return (
    <div className="mt-1.5 grid grid-cols-2 gap-2">
      {momoOperators.map((entry) => {
        const selected = entry.id === value;
        return (
          <button
            key={entry.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(entry.id)}
            className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 text-left transition ${selected ? "border-green bg-green text-white shadow-sm" : "border-border bg-white text-ink hover:border-green/40"}`}
          >
            <span className="text-[13px] font-bold">{entry.label}</span>
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${selected ? "text-white/70" : "text-muted"}`}>{entry.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PhoneInput({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <input
      className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green"
      inputMode="tel"
      autoComplete="tel"
      placeholder="0991234567"
      maxLength={13}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function AmountChips({
  amounts,
  value,
  onPick,
}: {
  amounts: number[];
  value: string;
  onPick: (amount: number) => void;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {amounts.map((amount) => {
        const selected = String(amount) === value;
        return (
          <button
            key={amount}
            type="button"
            onClick={() => onPick(amount)}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${selected ? "border-green bg-green/10 text-green" : "border-border bg-white text-muted hover:text-ink"}`}
          >
            MK {amount.toLocaleString("en-US")}
          </button>
        );
      })}
    </div>
  );
}

export function WaitingBanner({ message }: { message?: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-yellow/20 px-3 py-2.5 text-xs font-semibold text-[#7a5a16]">
      <span className="mt-0.5 inline-block size-3 shrink-0 animate-spin rounded-full border-2 border-[#7a5a16]/30 border-t-[#7a5a16]" />
      <span>{message ?? "Approve the payment prompt on your phone with your mobile money PIN."}</span>
    </div>
  );
}

export function validMomoPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 9 ? phone.replace(/[^\d+]/g, "") : null;
}
