import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";
import { canonicalOrigin } from "@/lib/site";
import { authConfigured, exchangeSupabaseSession, supabase } from "@/lib/supabase";

type Mode = "signin" | "signup" | "reset" | "newPassword";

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
  if (text.includes("auth session missing") || text.includes("session missing")) return "That link has expired or was already used. Request a new one below.";
  if (text.includes("for security purposes") || text.includes("rate limit") || text.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (text.includes("password")) return "Please use a password with at least 8 characters.";
  return message;
}

function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
  show,
  onToggle,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  show: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="relative">
      <input
        required
        type={show ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        minLength={8}
        className="!pr-10"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition hover:text-ink"
      >
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export default function SignInPage() {
  useSeo({
    title: "Sign in — Find Mabuku",
    description: "Sign in to save books to your shelf, track reading and keep your AI study work in one place.",
    canonicalPath: "/signin",
    noindex: true,
  });
  const search = useSearch();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const redirected = useRef(false);

  const params = new URLSearchParams(search);
  const requested = params.get("returnTo") ?? "";
  const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/dashboard";

  const configured = authConfigured();
  const [mode, setMode] = useState<Mode>(() => {
    const type = new URLSearchParams(search).get("type");
    return type === "recovery" ? "newPassword" : type === "signup" ? "signup" : "signin";
  });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => new URLSearchParams(search).get("error_description") ?? "");
  const [notice, setNotice] = useState("");
  const [recovering, setRecovering] = useState(() => new URLSearchParams(search).get("type") === "recovery");

  useEffect(() => {
    if (!user || redirected.current || recovering) return;
    redirected.current = true;
    setLocation(returnTo, { replace: true });
  }, [user, recovering, returnTo, setLocation]);

  // Supabase announces a recovery link by firing this event once the URL code
  // has been exchanged; hold the page on the "new password" step until saved.
  useEffect(() => {
    if (!configured) return;
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecovering(true);
        setMode("newPassword");
        setError("");
        setNotice("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [configured]);

  const finish = async (accessToken: string) => {
    await exchangeSupabaseSession(accessToken);
    await utils.auth.me.invalidate();
    setLocation(returnTo, { replace: true });
  };

  const submitEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!configured) {
      setError("Sign-in is being switched on. Please check back soon.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    if (mode === "signup" && !accepted) {
      setBusy(false);
      setError("Please accept the terms and privacy policy to create an account.");
      return;
    }
    try {
      const client = supabase();
      if (mode === "reset") {
        const { error: resetError } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${canonicalOrigin()}/signin?returnTo=${encodeURIComponent(returnTo)}`,
        });
        if (resetError) throw resetError;
        setNotice("Check your inbox. The link lets you choose a new password — look in spam if it hasn't arrived in a minute.");
        return;
      }
      if (mode === "newPassword") {
        if (password.length < 8) throw new Error("Please use a password with at least 8 characters.");
        if (password !== confirm) throw new Error("The two passwords don't match.");
        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) throw updateError;
        const { data: sessionData } = await client.auth.getSession();
        setRecovering(false);
        setNotice("Password updated. Taking you to your dashboard…");
        if (sessionData.session?.access_token) await finish(sessionData.session.access_token);
        return;
      }
      if (mode === "signup") {
        const { data, error: signUpError } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() || undefined },
            emailRedirectTo: `${canonicalOrigin()}/signin?returnTo=${encodeURIComponent(returnTo)}`,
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
    if (!configured) {
      setError("Sign-in is being switched on. Please check back soon.");
      return;
    }
    if (mode === "signup" && !accepted) {
      setError("Please accept the terms and privacy policy to create an account.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: oauthError } = await supabase().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${canonicalOrigin()}/signin?returnTo=${encodeURIComponent(returnTo)}`,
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
    setAccepted(false);
    setPassword("");
    setConfirm("");
  };

  const backToSignIn = () => {
    setRecovering(false);
    switchMode("signin");
  };

  const showTabs = mode === "signin" || mode === "signup";
  const showGoogle = mode === "signin" || mode === "signup";

  const heading =
    mode === "signup" ? "Create your account."
    : mode === "reset" ? "Reset your password."
    : mode === "newPassword" ? "Choose a new password."
    : "Welcome back.";

  const description =
    mode === "signup" ? "Free forever. An account lets you save resources and add material to the shelf."
    : mode === "reset" ? "Enter the email on your account and we'll send a link to set a new password."
    : mode === "newPassword" ? "Pick a new password for this account. You'll stay signed in on this device."
    : "Sign in to save books, follow your uploads and pick up where you left off.";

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
              {mode === "reset" || mode === "newPassword" ? <KeyRound size={24} /> : <Lock size={24} />}
            </div>
            <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">{heading}</h1>
            <p className="mt-2 text-sm leading-6 text-muted">{description}</p>

            {!configured && (
              <p role="status" className="mt-5 rounded-xl bg-yellow/20 p-3 text-xs font-semibold leading-5 text-[#8b641c]">
                Sign-in is being switched on. You can still read every book and past paper without an account.
              </p>
            )}

            {showTabs ? (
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
            ) : (
              <button type="button" onClick={backToSignIn} className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-ink">
                <ArrowLeft size={13} /> Back to sign in
              </button>
            )}

            <form onSubmit={submitEmail} className="mt-5 space-y-3.5">
              {mode === "signup" && (
                <label className="field-label">
                  Your name <span className="font-normal text-muted">(optional)</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Chisomo Banda" autoComplete="name" />
                </label>
              )}
              {mode !== "newPassword" && (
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
              )}
              {mode !== "reset" && (
                <label className="field-label">
                  <span className="flex items-center justify-between gap-3">
                    {mode === "newPassword" ? "New password" : "Password"}
                    {mode === "signin" && (
                      <button
                        type="button"
                        onClick={() => switchMode("reset")}
                        className="text-[11px] font-semibold normal-case tracking-normal text-green transition hover:text-green/80"
                      >
                        Forgot password?
                      </button>
                    )}
                  </span>
                  <PasswordField
                    value={password}
                    onChange={setPassword}
                    placeholder={mode === "signup" || mode === "newPassword" ? "At least 8 characters" : "Your password"}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    show={showPassword}
                    onToggle={() => setShowPassword((value) => !value)}
                  />
                </label>
              )}
              {mode === "newPassword" && (
                <label className="field-label">
                  Confirm new password
                  <PasswordField
                    value={confirm}
                    onChange={setConfirm}
                    placeholder="Type it again"
                    autoComplete="new-password"
                    show={showPassword}
                    onToggle={() => setShowPassword((value) => !value)}
                  />
                </label>
              )}

              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-semibold leading-5 text-red-600">{error}</p>}
              {notice && <p role="status" className="rounded-xl bg-green/10 p-3 text-xs font-semibold leading-5 text-green">{notice}</p>}

              {mode === "signup" && (
                <label className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={accepted}
                    onChange={(event) => {
                      setAccepted(event.target.checked);
                      if (event.target.checked) setError("");
                    }}
                  />
                  <span>
                    I accept the{" "}
                    <Link href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-green underline underline-offset-2">terms &amp; conditions</Link>{" "}
                    and{" "}
                    <Link href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-green underline underline-offset-2">privacy policy</Link>,
                    including how cookies and ads keep the library free.
                  </span>
                </label>
              )}

              <Button type="submit" disabled={busy || !configured} className="w-full bg-green text-white hover:bg-green/90">
                {busy ? <Loader2 size={16} className="animate-spin" /> : mode === "reset" || mode === "newPassword" ? <KeyRound size={15} /> : mode === "signin" ? <Lock size={15} /> : <User size={15} />}
                {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Save new password"}
              </Button>
            </form>

            {showGoogle && (
              <>
                <div className="my-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.18em] text-muted">
                  <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
                </div>

                <Button type="button" variant="outline" disabled={busy || !configured} onClick={continueWithGoogle} className="w-full">
                  <GoogleMark /> Continue with Google
                </Button>
              </>
            )}

            <p className="mt-6 flex items-start gap-2 text-[11px] leading-5 text-muted">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-green" />
              We only store your name, email and what you save. Reading the library never needs an account. By continuing you agree to the{" "}
              <Link href="/terms" className="font-semibold text-green underline underline-offset-2">terms</Link> and{" "}
              <Link href="/privacy" className="font-semibold text-green underline underline-offset-2">privacy policy</Link>.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
