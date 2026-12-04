import type { Express, Request, Response } from "express";
import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";
import * as db from "../db.js";
import { getSessionCookieOptions } from "./cookies.js";
import { clientIp, consume, limitFromEnv } from "./rateLimit.js";
import { sdk } from "./sdk.js";
import { verifySupabaseToken } from "./supabaseAuth.js";

async function handleSessionExchange(req: Request, res: Response) {
  const accessToken = typeof req.body?.accessToken === "string" ? req.body.accessToken.trim() : "";
  if (!accessToken) {
    res.status(400).json({ error: "accessToken is required" });
    return;
  }

  const allowed = consume(`auth:${clientIp(req)}`, {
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
    await db.upsertUser({
      openId: identity.id,
      name: identity.name,
      email: identity.email,
      loginMethod: "supabase",
      lastSignedIn: new Date(),
    });
    const user = await db.getUserByOpenId(identity.id);
    if (!user) throw new Error("User record was not created");

    const sessionToken = await sdk.createSessionToken(identity.id, {
      name: identity.name ?? "",
      expiresInMs: ONE_YEAR_MS,
    });

    res.cookie(COOKIE_NAME, sessionToken, {
      ...getSessionCookieOptions(req),
      maxAge: ONE_YEAR_MS,
    });

    // The token is returned as well so native apps can keep it in secure
    // storage and send it as `Authorization: Bearer <token>`.
    res.json({
      token: sessionToken,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error("[Auth] Session exchange failed", error instanceof Error ? error.message : "unknown error");
    res.status(500).json({ error: "Could not complete sign-in" });
  }
}

export function registerAuthRoutes(app: Express) {
  app.post("/api/auth/session", handleSessionExchange);
}
