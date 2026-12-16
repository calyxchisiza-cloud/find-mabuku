import type { Express, Request, Response } from "express";
import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";
import * as db from "../db.js";
import { getSessionCookieOptions } from "./cookies.js";
import { clientIp, consumeShared, limitFromEnv } from "./rateLimit.js";
import { sdk } from "./sdk.js";
import { ENV } from "./env.js";
import { verifySupabaseToken, type SupabaseIdentity } from "./supabaseAuth.js";
import { getSubscriptionStatus } from "../marketplace.js";
import { getAdsDecision } from "../settings.js";
import { sendWelcomeEmail } from "../email.js";

const SUBSCRIPTION_COOKIE = "fm_sub";

export class DisabledAccountError extends Error {
  constructor() {
    super("This account has been disabled. Contact support if you think this is a mistake.");
    this.name = "DisabledAccountError";
  }
}

function setSubscriptionCookie(req: Request, res: Response, active: boolean) {
  res.cookie(SUBSCRIPTION_COOKIE, active ? "1" : "0", {
    httpOnly: false,
    sameSite: "lax",
    secure: ENV.isProduction,
    path: "/",
    maxAge: 86_400_000,
  });
}

async function issueSession(req: Request, res: Response, identity: SupabaseIdentity) {
  await db.upsertUser({
    openId: identity.id,
    name: identity.name,
    email: identity.email,
    loginMethod: "supabase",
    lastSignedIn: new Date(),
  });
  const user = await db.getUserByOpenId(identity.id);
  if (!user) throw new Error("User record was not created");
  if (user.disabled) throw new DisabledAccountError();

  const sessionToken = await sdk.createSessionToken(identity.id, {
    name: identity.name ?? "",
    expiresInMs: ONE_YEAR_MS,
  });

  res.cookie(COOKIE_NAME, sessionToken, {
    ...getSessionCookieOptions(req),
    maxAge: ONE_YEAR_MS,
  });

  const subscription = await getSubscriptionStatus(user.id).catch(() => null);
  setSubscriptionCookie(req, res, Boolean(subscription?.active));

  return {
    token: sessionToken,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    subscriptionActive: Boolean(subscription?.active),
  };
}

function supabaseConfig() {
  const url = ENV.supabaseUrl.replace(/\/+$/, "");
  if (!url || !ENV.supabaseAnonKey) throw new Error("Account sign-in is not configured yet.");
  return { url, key: ENV.supabaseAnonKey };
}

async function supabaseAuthCall(path: string, body: unknown) {
  const { url, key } = supabaseConfig();
  const response = await fetch(`${url}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok) {
    const message =
      data.msg || data.error_description || data.message || data.error || "Sign-in could not be completed.";
    throw new Error(String(message));
  }
  return data;
}

async function handleSessionExchange(req: Request, res: Response) {
  const accessToken = typeof req.body?.accessToken === "string" ? req.body.accessToken.trim() : "";
  if (!accessToken) {
    res.status(400).json({ error: "accessToken is required" });
    return;
  }

  const allowed = await consumeShared(`auth:${clientIp(req)}`, {
    limit: limitFromEnv("AUTH_RATE_LIMIT_MAX", 30),
    windowMs: limitFromEnv("AUTH_RATE_LIMIT_WINDOW_MS", 10 * 60 * 1000),
  });
  if (!allowed) {
    res.status(429).json({ error: "Too many sign-in attempts. Please wait and try again." });
    return;
  }

  let identity;
  try {
    identity = await verifySupabaseToken(accessToken);
  } catch (error) {
    res.status(401).json({ error: error instanceof Error ? error.message : "Sign-in could not be verified" });
    return;
  }

  try {
    res.json(await issueSession(req, res, identity));
  } catch (error) {
    if (error instanceof DisabledAccountError) {
      res.status(403).json({ error: error.message });
      return;
    }
    console.error("[Auth] Session exchange failed", error instanceof Error ? error.message : "unknown error");
    res.status(500).json({ error: "Could not complete sign-in" });
  }
}

async function handleSignIn(req: Request, res: Response) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    res.status(400).json({ error: "Enter your email and password." });
    return;
  }
  const allowed = await consumeShared(`mobile-signin:${clientIp(req)}`, {
    limit: limitFromEnv("AUTH_RATE_LIMIT_MAX", 30),
    windowMs: limitFromEnv("AUTH_RATE_LIMIT_WINDOW_MS", 10 * 60 * 1000),
  });
  if (!allowed) {
    res.status(429).json({ error: "Too many sign-in attempts. Please wait and try again." });
    return;
  }
  try {
    const data = await supabaseAuthCall("token?grant_type=password", { email, password });
    const accessToken = typeof data.access_token === "string" ? data.access_token : "";
    if (!accessToken) throw new Error("Sign-in did not return a session.");
    const identity = await verifySupabaseToken(accessToken);
    res.json(await issueSession(req, res, identity));
  } catch (error) {
    if (error instanceof DisabledAccountError) {
      res.status(403).json({ error: error.message });
      return;
    }
    res.status(401).json({ error: error instanceof Error ? error.message : "Sign-in failed." });
  }
}

async function handleSignUp(req: Request, res: Response) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 120) : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: "Use a password with at least 8 characters." });
    return;
  }
  const allowed = await consumeShared(`mobile-signup:${clientIp(req)}`, {
    limit: limitFromEnv("AUTH_RATE_LIMIT_MAX", 30),
    windowMs: limitFromEnv("AUTH_RATE_LIMIT_WINDOW_MS", 10 * 60 * 1000),
  });
  if (!allowed) {
    res.status(429).json({ error: "Too many sign-up attempts. Please wait and try again." });
    return;
  }
  try {
    const data = await supabaseAuthCall("signup", { email, password, data: name ? { full_name: name } : {} });
    const accessToken = typeof data.access_token === "string" ? data.access_token : "";
    if (!accessToken) {
      res.json({
        requiresConfirmation: true,
        message: "Account created. Check your email for the confirmation link, then sign in.",
      });
      return;
    }
    const identity = await verifySupabaseToken(accessToken);
    const session = await issueSession(req, res, identity);
    await sendWelcomeEmail({ email, name: name || session.user.name }).catch((error) =>
      console.warn("[Email] welcome:", error instanceof Error ? error.message : error),
    );
    res.json(session);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the account.";
    res.status(/already|registered|exists/i.test(message) ? 409 : 400).json({ error: message });
  }
}

async function handleSubscriptionFlag(req: Request, res: Response) {
  try {
    const user = await sdk.authenticateRequest(req as Parameters<typeof sdk.authenticateRequest>[0]);
    const subscription = await getSubscriptionStatus(user.id);
    setSubscriptionCookie(req, res, subscription.active);
    res.json({ active: subscription.active, currentPeriodEnd: subscription.currentPeriodEnd, daysLeft: subscription.daysLeft, priceMwk: subscription.priceMwk });
  } catch {
    setSubscriptionCookie(req, res, false);
    res.json({ active: false });
  }
}

async function handleAdsConfig(req: Request, res: Response) {
  let user: Awaited<ReturnType<typeof sdk.authenticateRequest>> | null = null;
  try {
    user = await sdk.authenticateRequest(req as Parameters<typeof sdk.authenticateRequest>[0]);
  } catch {
    user = null;
  }
  const subscription = user ? await getSubscriptionStatus(user.id).catch(() => null) : null;
  const decision = await getAdsDecision(user, Boolean(subscription?.active)).catch(() => ({ enabled: true, adFree: false, reason: "fallback" as const }));
  res.set("Cache-Control", "no-store, private").json(decision);
}

export function registerAuthRoutes(app: Express) {
  app.post("/api/auth/session", handleSessionExchange);
  app.post("/api/auth/signin", handleSignIn);
  app.post("/api/auth/signup", handleSignUp);
  app.get("/api/subscription/flag", handleSubscriptionFlag);
  app.get("/api/ads/config", handleAdsConfig);
}
