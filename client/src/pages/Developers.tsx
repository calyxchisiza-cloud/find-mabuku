import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Check, Copy, Database, FileJson, FileUp, KeyRound, Loader2, Play, RefreshCw, ShieldCheck, Terminal, Webhook } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";

const sections = [
  { id: "overview", label: "Overview" },
  { id: "quickstart", label: "Quickstart" },
  { id: "api", label: "API reference" },
  { id: "explorer", label: "API explorer" },
  { id: "sdks", label: "SDKs & libraries" },
  { id: "webhooks", label: "Webhooks" },
  { id: "faq", label: "FAQ" },
];

const endpoints = [
  { method: "GET", path: "/api/v1/me", copy: "Your organisation profile, plan and usage." },
  { method: "GET", path: "/api/v1/catalog", copy: "Published papers and books. Filter by type, subject, form, qualification or search text." },
  { method: "GET", path: "/api/v1/items/:type/:id", copy: "One catalogue record. Type is paper or resource." },
  { method: "GET", path: "/api/v1/items/:type/:id/file", copy: "Stream or redirect to the PDF. Supports HTTP range requests." },
  { method: "POST", path: "/api/v1/uploads", copy: "Send a PDF or a source link into the moderation queue." },
  { method: "GET", path: "/api/v1/usage", copy: "Requests and uploads used this month." },
];

const events = [
  { name: "item.published", copy: "A paper or book became visible in the public catalogue." },
  { name: "item.updated", copy: "Title, description, rights status or another field changed." },
  { name: "item.removed", copy: "An item was unpublished or removed from the shelf." },
  { name: "upload.received", copy: "Your API upload arrived and is waiting for moderation." },
  { name: "upload.published", copy: "An upload you sent was approved and published." },
];

const included = [
  { icon: Database, title: "Catalogue feed", copy: "Read the same published catalogue the website shows, with file links for hosted documents." },
  { icon: FileUp, title: "Book uploads", copy: "Push PDFs or source links into the moderation queue. Nothing goes live without review." },
  { icon: Webhook, title: "Signed webhooks", copy: "Receive an HMAC-signed POST when the catalogue changes, with automatic retries." },
  { icon: KeyRound, title: "Keys you control", copy: "Create and revoke secret keys inside your dashboard. Keys are shown once and stored hashed." },
  { icon: RefreshCw, title: "Usage you can see", copy: "A running count of requests and uploads each month, plus recent webhook deliveries." },
  { icon: ShieldCheck, title: "Rights-first catalog", copy: "Every item has passed a rights review. Files that cannot be shared are never exposed by the API." },
];

const faqs = [
  { q: "Who is the developer package for?", a: "Schools, colleges, universities, NGOs and companies that want the catalogue inside their own library system, website, app or data pipeline." },
  { q: "Do I need the plan before creating keys?", a: "You can register an account and save your organisation details for free. Keys, uploads and webhooks switch on when the developer plan is active." },
  { q: "Can I upload any book?", a: "No. You must own the rights, have written permission, or upload public-domain material. A moderator checks every upload, and you confirm the rights status when you send it." },
  { q: "What happens when my plan lapses?", a: "Your keys stop working until the plan is renewed. Catalogue data you already stored on your side is unaffected. Saved keys and webhooks remain listed in your dashboard." },
  { q: "How are webhooks authenticated?", a: "Each delivery carries X-Mabuku-Timestamp and X-Mabuku-Signature. The signature is sha256=HMAC_SHA256(secret, timestamp + '.' + body). Compare it before trusting a payload." },
  { q: "Are there limits?", a: "Yes: 10,000 API requests and 50 uploads a calendar month, up to 5 active keys and 5 webhooks. The dashboard and /api/v1/usage show where you are." },
  { q: "Is there an npm or Packagist package?", a: "Not yet. The JavaScript client, OpenAPI spec and the copy-paste helpers below are everything you need today; they are dependency-free and versioned with the API." },
];

async function copyText(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied.`);
  } catch {
    toast.error("Could not copy. Select the text and copy manually.");
  }
}

function CodeBlock({ title, children, copyValue }: { title: string; children: string; copyValue?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-ink/10 bg-ink text-white">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/50">{title}</p>
        <button
          type="button"
          onClick={() => void copyText(copyValue ?? children, title)}
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <Copy size={11} /> Copy
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[12px] leading-6 text-white/85"><code>{children}</code></pre>
    </div>
  );
}

type Preset = "me" | "catalog" | "item" | "usage";

function ApiExplorer() {
  const [secret, setSecret] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [preset, setPreset] = useState<Preset>("me");
  const [catalogType, setCatalogType] = useState("all");
  const [form, setForm] = useState("");
  const [subject, setSubject] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState("10");
  const [itemType, setItemType] = useState("resource");
  const [itemId, setItemId] = useState("");
  const [result, setResult] = useState<{ status: number; ms: number; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const origin = typeof window === "undefined" ? "https://find-mabuku.vercel.app" : window.location.origin;
  const path = (() => {
    if (preset === "me") return "/api/v1/me";
    if (preset === "usage") return "/api/v1/usage";
    if (preset === "item") return `/api/v1/items/${itemType}/${itemId.trim() || "1"}`;
    const params = new URLSearchParams();
    if (catalogType !== "all") params.set("type", catalogType);
    if (form.trim()) params.set("form", form.trim());
    if (subject.trim()) params.set("subject", subject.trim());
    if (q.trim()) params.set("q", q.trim());
    if (limit.trim()) params.set("limit", limit.trim());
    return `/api/v1/catalog${params.size ? `?${params}` : ""}`;
  })();
  const curl = `curl "${origin}${path}" \\\n  -H "Authorization: Bearer fm_sk_your_key"`;

  const send = async () => {
    if (!secret.trim()) {
      setError("Paste a secret key first. Create one at Dashboard → Developer tools.");
      return;
    }
    setPending(true);
    setError(null);
    setResult(null);
    const started = performance.now();
    try {
      const response = await fetch(path, { headers: { Authorization: `Bearer ${secret.trim()}` } });
      const text = await response.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* keep the raw text */
      }
      setResult({ status: response.status, ms: Math.round(performance.now() - started), body: body.slice(0, 20000) });
      if (response.status === 401) setError("That key was rejected. Use the secret fm_sk_… key and check the developer plan is active.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request failed. Check your connection.");
    } finally {
      setPending(false);
    }
  };

  const presetButton = (id: Preset, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => { setPreset(id); setResult(null); setError(null); }}
      className={`rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${preset === id ? "bg-green text-white" : "bg-paper text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );

  const inputClass = "h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green";

  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-border bg-white p-5">
        <div className="flex flex-wrap gap-1.5">{presetButton("me", "Me")}{presetButton("catalog", "Catalog")}{presetButton("item", "One item")}{presetButton("usage", "Usage")}</div>

        <label className="mt-5 block">
          <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Secret key</span>
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-white px-3 focus-within:border-green">
            <KeyRound size={14} className="shrink-0 text-muted" />
            <input
              type={showKey ? "text" : "password"}
              value={secret}
              onChange={(event) => { setSecret(event.target.value); setError(null); }}
              placeholder="fm_sk_…"
              autoComplete="off"
              spellCheck={false}
              aria-label="Secret API key"
              className="h-10 w-full bg-transparent font-mono text-[12px] text-ink outline-none placeholder:text-muted/60"
            />
            <button type="button" onClick={() => setShowKey((value) => !value)} className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-muted hover:text-ink">
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        {preset === "catalog" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Type</span>
              <select value={catalogType} onChange={(event) => setCatalogType(event.target.value)} className={`mt-1.5 ${inputClass}`}>
                <option value="all">Everything</option>
                <option value="resources">Books</option>
                <option value="papers">Past papers</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Form</span>
              <input value={form} onChange={(event) => setForm(event.target.value)} placeholder="e.g. Form 3" className={`mt-1.5 ${inputClass}`} />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Subject</span>
              <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Biology" className={`mt-1.5 ${inputClass}`} />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Search</span>
              <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="title text" className={`mt-1.5 ${inputClass}`} />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Limit</span>
              <input value={limit} onChange={(event) => setLimit(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="10" className={`mt-1.5 ${inputClass}`} />
            </label>
          </div>
        )}

        {preset === "item" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Item type</span>
              <select value={itemType} onChange={(event) => setItemType(event.target.value)} className={`mt-1.5 ${inputClass}`}>
                <option value="resource">resource (book)</option>
                <option value="paper">paper</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Item id</span>
              <input value={itemId} onChange={(event) => setItemId(event.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="e.g. 12" className={`mt-1.5 ${inputClass}`} />
            </label>
          </div>
        )}

        <div className="mt-4 rounded-xl bg-paper px-3 py-2 font-mono text-[11px] text-ink">
          <span className="rounded bg-green/10 px-1.5 py-0.5 text-[9px] font-bold text-green">GET</span> {path}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={() => void send()} disabled={pending} className="bg-green text-white hover:bg-green/90">
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} />} Send request
          </Button>
          <button type="button" onClick={() => void copyText(curl, "cURL")} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted transition hover:text-ink">
            <Terminal size={13} /> Copy cURL
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-muted">Your key stays in this browser tab and is sent only to the Find Mabuku API. Explorer calls count toward your monthly quota.</p>
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</p>}
      </div>

      <div className="flex min-h-[20rem] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-ink text-white">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/50">Response</p>
          <div className="flex items-center gap-2">
            {result && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${result.status < 300 ? "bg-green/20 text-green-300" : "bg-red-500/20 text-red-300"}`}>
                {result.status} · {result.ms} ms
              </span>
            )}
            <button
              type="button"
              disabled={!result}
              onClick={() => result && void copyText(result.body, "Response")}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/50 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <Copy size={11} /> JSON
            </button>
          </div>
        </div>
        <pre className="max-h-[26rem] flex-1 overflow-auto p-4 text-[12px] leading-6 text-white/85">
          <code>{result ? result.body : "// Send a request to see the JSON here.\n// Try GET /api/v1/me first, then browse the catalogue."}</code>
        </pre>
      </div>
    </div>
  );
}

export default function DevelopersPage() {
  useSeo({
    title: "Developers — Library API, API Explorer, SDKs & Webhooks | Find Mabuku",
    description:
      "Integrate the Find Mabuku catalogue into your school, college or system: API reference, a live API explorer, Node/PHP/Python helpers, OpenAPI spec, uploads, signed webhooks and usage limits. MK 15,000 a month.",
    canonicalPath: "/developers",
  });
  const { user } = useAuth();
  const { data: pricing } = trpc.subscription.plans.useQuery(undefined, { staleTime: 5 * 60_000 });
  const price = pricing?.prices.developer ?? 15_000;
  const startHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;
  const [activeSection, setActiveSection] = useState("overview");

  useEffect(() => {
    const sync = () => {
      let current = sections[0].id;
      for (const section of sections) {
        const node = document.getElementById(section.id);
        if (node && node.getBoundingClientRect().top <= 170) current = section.id;
      }
      setActiveSection(current);
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, []);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <span className="kicker"><FileJson size={14} /> Developer &amp; institution package</span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">Put the Mabuku library inside your own system.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Read the catalogue through a REST API, send your own books for review, and get a signed webhook whenever the shelf changes. Everything you need — reference, explorer, SDKs and webhooks — lives on this page.</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild className="h-11 rounded-lg bg-green text-white hover:bg-ink"><Link href={startHref}><BadgeCheck size={16} /> Add the developer plan — MK {price.toLocaleString("en-US")}/month</Link></Button>
              <Button asChild variant="outline" className="h-11 rounded-lg border-ink/20"><a href="#explorer">Try the API explorer</a></Button>
            </div>
            <p className="mt-3 text-xs text-muted">Included in the same dashboard as Mabuku Plus. Pay with Airtel Money or TNM Mpamba.</p>
          </div>
        </section>

        <div className="sticky top-[82px] z-30 border-y border-border bg-[#fdfbf6]/95 backdrop-blur-md">
          <nav className="container flex gap-1 overflow-x-auto py-2" aria-label="Developer docs">
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${activeSection === section.id ? "bg-green text-white" : "text-muted hover:bg-cream hover:text-ink"}`}
              >
                {section.label}
              </a>
            ))}
          </nav>
        </div>

        <section id="overview" className="container scroll-mt-32 py-14 sm:py-16">
          <p className="eyebrow">What is included</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">One plan, the whole library pipe.</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {included.map((item) => (
              <div key={item.title} className="rounded-2xl border border-border bg-white p-6">
                <span className="paper-icon"><item.icon size={20} /></span>
                <h3 className="mt-4 font-display text-lg font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{item.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="quickstart" className="scroll-mt-32 border-y border-border bg-[#f2f3ec] py-16">
          <div className="container grid gap-10 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="eyebrow">Quickstart</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Four steps from account to first call.</h2>
              <ol className="mt-7 space-y-5">
                {[
                  { title: "Create an account", copy: "Any free account works. You do not need the plan to register as a school or organisation." },
                  { title: "Add the developer plan", copy: `Dashboard → Wallet & plan → Plans → Developer & institution (MK ${price.toLocaleString("en-US")} a month). It includes everything in Mabuku Plus.` },
                  { title: "Save your organisation profile", copy: "Dashboard → Developer tools. Add the school, college or company name, contact person and what you plan to build." },
                  { title: "Create a key and a webhook", copy: "Copy the secret key once, store it in your server environment, and subscribe your HTTPS endpoint to the events you need." },
                ].map((step, index) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green text-sm font-bold text-white">{index + 1}</span>
                    <div><p className="font-semibold text-ink">{step.title}</p><p className="mt-1 text-sm leading-6 text-muted">{step.copy}</p></div>
                  </li>
                ))}
              </ol>
              <Button asChild className="mt-7 rounded-lg bg-green text-white hover:bg-ink"><Link href={startHref}>Open my dashboard <ArrowRight size={15} /></Link></Button>
            </div>
            <div className="rounded-2xl border border-border bg-white p-6">
              <div className="flex items-center gap-3"><span className="paper-icon"><KeyRound size={20} /></span><h3 className="font-display text-xl font-semibold text-ink">Good to know</h3></div>
              <ul className="mt-5 space-y-3 text-sm leading-6 text-muted">
                {[
                  "Secret keys start with fm_sk_ and are shown one time only.",
                  "Send them as Authorization: Bearer fm_sk_… over HTTPS.",
                  "Admins cannot buy, sell or subscribe, so use a normal account for this plan.",
                  "When a key leaks, revoke it in the dashboard and create a new one.",
                  "Uploads stay in the moderation queue until a human approves them.",
                  "The API never exposes files without an approved rights status.",
                ].map((line) => (
                  <li key={line} className="flex gap-3"><Check size={16} className="mt-0.5 shrink-0 text-green" /> {line}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="api" className="container scroll-mt-32 py-16">
          <p className="eyebrow">API reference</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Small, predictable endpoints.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Every authenticated request uses your secret key. Responses are JSON except the file endpoint, which streams the PDF or redirects to the CDN copy. Base URL: <span className="font-mono text-[12px] text-ink">https://find-mabuku.vercel.app/api/v1</span>.</p>
          <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-[10px] font-bold uppercase tracking-[.14em] text-muted">
                <tr><th className="px-4 py-3">Method</th><th className="px-4 py-3">Path</th><th className="px-4 py-3">What it does</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {endpoints.map((endpoint) => (
                  <tr key={`${endpoint.method}-${endpoint.path}`}>
                    <td className="px-4 py-3"><span className={`rounded px-2 py-0.5 text-[10px] font-bold ${endpoint.method === "GET" ? "bg-green/10 text-green" : "bg-yellow/20 text-ink"}`}>{endpoint.method}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-ink">{endpoint.path}</td>
                    <td className="px-4 py-3 text-muted">{endpoint.copy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <CodeBlock title="Read the catalogue">{`curl "https://find-mabuku.vercel.app/api/v1/catalog?type=resources&form=Form%204&limit=20" \\
  -H "Authorization: Bearer fm_sk_your_key"`}</CodeBlock>
            <CodeBlock title="Download a PDF">{`curl -L "https://find-mabuku.vercel.app/api/v1/items/resource/12/file" \\
  -H "Authorization: Bearer fm_sk_your_key" \\
  -o book.pdf`}</CodeBlock>
            <CodeBlock title="Send an upload">{`curl -X POST "https://find-mabuku.vercel.app/api/v1/uploads" \\
  -H "Authorization: Bearer fm_sk_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Our Form 2 Agriculture Notes",
    "resourceType": "course_material",
    "form": "Form 2",
    "subject": "Agriculture",
    "rightsStatus": "user_owned",
    "rightsConfirmed": true,
    "fileName": "agriculture-form-2.pdf",
    "fileBase64": "<base64 PDF>"
  }'`}</CodeBlock>
            <CodeBlock title="Paging through results">{`# total is the count after filters; page with limit + offset.
curl "https://find-mabuku.vercel.app/api/v1/catalog?limit=50&offset=50" \\
  -H "Authorization: Bearer fm_sk_your_key"

# 401 unauthorized · 404 not_found · 429 quota_exceeded
# Errors always look like: { "error": { "code", "message" } }`}</CodeBlock>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild variant="outline" className="rounded-lg border-ink/20"><a href="/openapi.json" download><FileJson size={15} /> Download OpenAPI spec</a></Button>
            <Button asChild variant="outline" className="rounded-lg border-ink/20"><a href="#explorer"><Play size={15} /> Try a live call</a></Button>
          </div>
        </section>

        <section id="explorer" className="scroll-mt-32 border-y border-border bg-[#f2f3ec] py-16">
          <div className="container">
            <p className="eyebrow">API explorer</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Run a request without leaving the page.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Paste a secret key from your dashboard, choose an endpoint and send it. The response is shown as JSON with the status code. Nothing is stored — reload and the key is gone.</p>
            <ApiExplorer />
          </div>
        </section>

        <section id="sdks" className="container scroll-mt-32 py-16">
          <p className="eyebrow">SDKs &amp; libraries</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Drop-in helpers, no build step.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">There is no npm or Packagist package yet. Instead, the JavaScript client is a single dependency-free file you can vendor into any Node, Bun, Deno or browser project, and the snippets below work with the frameworks most schools already use.</p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-white p-6">
              <div className="flex items-center gap-3"><span className="paper-icon"><Terminal size={20} /></span><h3 className="font-display text-xl font-semibold text-ink">JavaScript client</h3></div>
              <p className="mt-3 text-sm leading-6 text-muted">ES module with <span className="font-mono text-[12px]">get()</span>, <span className="font-mono text-[12px]">catalog()</span>, <span className="font-mono text-[12px]">upload()</span> and <span className="font-mono text-[12px]">verifyWebhook()</span>. Node 18+, Bun, Deno and the browser. No dependencies.</p>
              <Button asChild className="mt-5 rounded-lg bg-green text-white hover:bg-ink"><a href="/sdk/find-mabuku.js" download>Download find-mabuku.js</a></Button>
            </div>
            <div className="rounded-2xl border border-border bg-white p-6">
              <div className="flex items-center gap-3"><span className="paper-icon"><FileJson size={20} /></span><h3 className="font-display text-xl font-semibold text-ink">OpenAPI 3.1 spec</h3></div>
              <p className="mt-3 text-sm leading-6 text-muted">Import into Postman, Insomnia, Swagger UI or generate a typed client for any language. Describes all six endpoints, parameters, upload body and error shape.</p>
              <Button asChild variant="outline" className="mt-5 rounded-lg border-ink/20"><a href="/openapi.json" download>Download openapi.json</a></Button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <CodeBlock title="Node 18+ / Bun / Deno">{`import { createMabukuClient } from "./find-mabuku.js";

const mabuku = createMabukuClient({ key: process.env.MABUKU_KEY });

const catalog = await mabuku.catalog({
  type: "resources",
  form: "Form 3",
  subject: "Biology",
  limit: 20,
});

for (const item of catalog.items) {
  console.log(item.title, item.fileUrl);
}`}</CodeBlock>
            <CodeBlock title="PHP 8 / Laravel">{`use Illuminate\\Support\\Facades\\Http;

$catalog = Http::withToken(config('services.mabuku.key'))
    ->timeout(30)
    ->get('https://find-mabuku.vercel.app/api/v1/catalog', [
        'type' => 'resources',
        'form' => 'Form 4',
    ])
    ->throw()
    ->json();

foreach ($catalog['items'] as $item) {
    echo $item['title'] . "\\n";
}`}</CodeBlock>
            <CodeBlock title="Python 3 (requests)">{`import os
import requests

base = "https://find-mabuku.vercel.app/api/v1"
headers = {"Authorization": f"Bearer {os.environ['MABUKU_KEY']}"}

r = requests.get(
    f"{base}/catalog",
    params={"type": "papers", "form": "Form 4"},
    headers=headers,
    timeout=30,
)
r.raise_for_status()

for item in r.json()["items"]:
    print(item["title"], item["fileUrl"])`}</CodeBlock>
            <CodeBlock title="Upload a PDF (Node)">{`import { readFile } from "node:fs/promises";
import { createMabukuClient } from "./find-mabuku.js";

const mabuku = createMabukuClient({ key: process.env.MABUKU_KEY });
const bytes = await readFile("./agriculture-form-2.pdf");

const queued = await mabuku.upload({
  title: "Form 2 Agriculture Notes",
  resourceType: "course_material",
  form: "Form 2",
  subject: "Agriculture",
  rightsStatus: "user_owned",
  rightsConfirmed: true,
  fileName: "agriculture-form-2.pdf",
  fileBase64: bytes.toString("base64"),
});

console.log(queued); // waiting for moderation`}</CodeBlock>
          </div>
        </section>

        <section id="webhooks" className="scroll-mt-32 border-y border-border bg-[#f2f3ec] py-16">
          <div className="container grid gap-10 lg:grid-cols-[.9fr_1.1fr] lg:items-start">
            <div>
              <p className="eyebrow">Webhook events</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Know the moment the shelf moves.</h2>
              <p className="mt-4 text-sm leading-7 text-muted">Subscribe to all five events or just the ones you need. Deliveries retry after 1 minute, 5 minutes, 30 minutes, 2 hours and 6 hours before they are marked failed. The dashboard shows every attempt.</p>
              <div className="mt-6 space-y-3">
                {events.map((event) => (
                  <div key={event.name} className="flex gap-3 rounded-xl border border-border bg-white p-4">
                    <Webhook size={18} className="mt-0.5 shrink-0 text-green" />
                    <div><p className="font-mono text-[12px] font-semibold text-ink">{event.name}</p><p className="mt-1 text-sm leading-6 text-muted">{event.copy}</p></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <CodeBlock title="Verify a webhook (Node)">{`import { createHmac, timingSafeEqual } from "node:crypto";

const timestamp = req.headers["x-mabuku-timestamp"];
const given = req.headers["x-mabuku-signature"];
const body = rawBody; // the exact bytes you received
const expected = "sha256=" + createHmac("sha256", process.env.MABUKU_WEBHOOK_SECRET)
  .update(timestamp + "." + body)
  .digest("hex");

if (!timingSafeEqual(Buffer.from(expected), Buffer.from(given))) {
  return res.status(401).end();
}
const { event, data } = JSON.parse(body);
// item.published, item.updated, item.removed, upload.received, upload.published`}</CodeBlock>
              <CodeBlock title="Verify a webhook (PHP)">{`$timestamp = $_SERVER['HTTP_X_MABUKU_TIMESTAMP'] ?? '';
$given = $_SERVER['HTTP_X_MABUKU_SIGNATURE'] ?? '';
$body = file_get_contents('php://input');

$expected = 'sha256=' . hash_hmac(
    'sha256',
    $timestamp . '.' . $body,
    getenv('MABUKU_WEBHOOK_SECRET')
);

if (!hash_equals($expected, $given)) {
    http_response_code(401);
    exit;
}
$payload = json_decode($body, true);`}</CodeBlock>
              <CodeBlock title="Verify a webhook (Python / Flask)">{`import hashlib, hmac, os

timestamp = request.headers["X-Mabuku-Timestamp"]
given = request.headers["X-Mabuku-Signature"]
body = request.get_data(as_text=True)

expected = "sha256=" + hmac.new(
    os.environ["MABUKU_WEBHOOK_SECRET"].encode(),
    f"{timestamp}.{body}".encode(),
    hashlib.sha256,
).hexdigest()

if not hmac.compare_digest(expected, given):
    abort(401)

payload = request.get_json(force=True)`}</CodeBlock>
            </div>
          </div>
        </section>

        <section id="faq" className="container scroll-mt-32 py-16">
          <p className="eyebrow">Common questions</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">What institutions ask us.</h2>
          <div className="mt-8 grid gap-3 lg:grid-cols-2">
            {faqs.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 rounded-2xl bg-green p-7 text-white sm:flex sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-2xl font-semibold">Ready to connect your institution?</h3>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">Create a free account, add the developer plan, and your first key is ready in minutes.</p>
            </div>
            <Button asChild className="mt-5 h-11 rounded-lg bg-white text-green hover:bg-white/90 sm:mt-0"><Link href={startHref}>Get started <ArrowRight size={15} /></Link></Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
