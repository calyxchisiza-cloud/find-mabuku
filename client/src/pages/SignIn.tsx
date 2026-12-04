import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { trpc } from "@/lib/trpc";
import { authConfigured, exchangeSupabaseSession, supabase } from "@/lib/supabase";

type Mode = "signin" | "signup";

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z" />
    </svg>
  );
}

function friendlyAuthError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) return "That email and password don't match. Check them and try again.";
  if (text.includes("email not confirmed")) return "Please confirm your email first. Open the link we sent, then sign in.";
  if (text.includes("already registered") || text.includes("already been registered")) return "An account with this email already exists. Try signing in instead.";
  if (text.includes("password")) return "Please use a password with at least 8 characters.";
  if (text.includes("rate limit") || text.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  return message;
}

export default function SignInPage() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const redirected = useRef(false);

  const params = new URLSearchParams(search);
  const requested = params.get("returnTo") ?? "";
  const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/dashboard";

  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user || redirected.current) return;
    redirected.current = true;
    setLocation(returnTo, { replace: true });
  }, [user, returnTo, setLocation]);

  const finish = async (accessToken: string) => {
    await exchangeSupabaseSession(accessToken);
    await utils.auth.me.invalidate();
    setLocation(returnTo, { replace: true });
  };

  const submitEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!authConfigured()) {
      setError("Sign-in isn't switched on yet. Please try again later.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const client = supabase();
      if (mode === "signup") {
        const { data, error: signUpError } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() || undefined },
            emailRedirectTo: `${window.location.origin}/signin?returnTo=${encodeURIComponent(returnTo)}`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          await finish(data.session.access_token);
        } else {
          setNotice("Almost there — check your inbox for a confirmation link, then come back and sign in.");
        }
      } else {
        const { data, error: signInError } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        if (!data.session) throw new Error("Sign-in did not return a session. Please try again.");
        await finish(data.session.access_token);
      }
    } catch (err) {
      setError(friendlyAuthError(err instanceof Error ? err.message : "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    if (!authConfigured()) {
      setError("Sign-in isn't switched on yet. Please try again later.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: oauthError } = await supabase().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/signin?returnTo=${encodeURIComponent(returnTo)}`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (oauthError) throw oauthError;
    } catch (err) {
      setBusy(false);
      setError(friendlyAuthError(err instanceof Error ? err.message : "Google sign-in could not start."));
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main className="container flex min-h-[72vh] items-center justify-center py-14">
        <div className="w-full max-w-md">
          <Link href="/library" className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-ink">
            <ArrowLeft size={14} /> Keep browsing without an account
          </Link>

          <div className="rounded-3xl border border-border bg-white p-7 shadow-[0_20px_50px_rgba(23,32,29,.06)] sm:p-8">
            <div className="flex size-14 items-center justify-center rounded-full bg-green/10 text-green">
              <Lock size={24} />
            </div>
            <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">
              {mode === "signin" ? "Welcome back." : "Create your account."}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              {mode === "signin"
                ? "Sign in to save books, follow your uploads and pick up where you left off."
                : "Free forever. An account lets you save resources and add material to the shelf."}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-cream p-1" role="tablist" aria-label="Sign in or create an account">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                onClick={() => switchMode("signin")}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signin" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => switchMode("signup")}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signup" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={submitEmail} className="mt-5 space-y-3.5">
              {mode === "signup" && (
                <label className="field-label">
                  Your name <span className="font-normal text-muted">(optional)</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Chisomo Banda" autoComplete="name" />
                </label>
              )}
              <label className="field-label">
                Email
                <div className="relative">
                  <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="!pl-9"
                  />
                </div>
              </label>
              <label className="field-label">
                Password
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  minLength={8}
                />
              </label>

              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-semibold leading-5 text-red-600">{error}</p>}
              {notice && <p role="status" className="rounded-xl bg-green/10 p-3 text-xs font-semibold leading-5 text-green">{notice}</p>}

              <Button type="submit" disabled={busy} className="w-full bg-green text-white hover:bg-green/90">
                {busy ? <Loader2 size={16} className="animate-spin" /> : mode === "signin" ? <Lock size={15} /> : <User size={15} />}
                {mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>

            <div className="my-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.18em] text-muted">
              <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
            </div>

            <Button type="button" variant="outline" disabled={busy} onClick={continueWithGoogle} className="w-full">
              <GoogleMark /> Continue with Google
            </Button>

            <p className="mt-6 flex items-start gap-2 text-[11px] leading-5 text-muted">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-green" />
              We only store your name, email and what you save. Reading the library never needs an account.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
