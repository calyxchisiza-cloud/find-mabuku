import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SESSION_STORAGE_KEY } from "./session";

export { SESSION_STORAGE_KEY };

let client: SupabaseClient | null = null;

export function authConfigured(): boolean {
  const config = window.__PLATFORM_CONFIG__;
  return Boolean(config?.supabaseUrl && config?.supabaseAnonKey);
}

export function supabase(): SupabaseClient {
  const config = window.__PLATFORM_CONFIG__;
  if (!config?.supabaseUrl || !config?.supabaseAnonKey) {
    throw new Error("Sign-in is not configured yet.");
  }
  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

export type SessionExchangeResult = {
  token: string;
  user: { id: number; name: string | null; email: string | null; role: "user" | "admin" };
};

/**
 * Trades a Supabase access token for a long-lived app session. The server also
 * sets the cookie; the returned token is kept in sessionStorage so requests
 * still authenticate when a browser blocks the cookie.
 */
export async function exchangeSupabaseSession(accessToken: string): Promise<SessionExchangeResult> {
  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ accessToken }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof body?.error === "string" ? body.error : "Sign-in could not be completed.");
  }
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, body.token);
  } catch {
    // sessionStorage unavailable
  }
  return body as SessionExchangeResult;
}

export async function signOutEverywhere(): Promise<void> {
  try {
    await supabase().auth.signOut();
  } catch {
    // Ignore: the app session is cleared either way.
  }
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // sessionStorage unavailable
  }
}
