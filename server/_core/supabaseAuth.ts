import { ENV } from "./env.js";

export type SupabaseIdentity = {
  id: string;
  email: string | null;
  name: string | null;
};

function supabaseBase(): string {
  const url = ENV.supabaseUrl.trim().replace(/\/+$/, "");
  if (!url || !ENV.supabaseAnonKey) {
    throw new Error("Supabase auth is not configured (SUPABASE_URL / SUPABASE_ANON_KEY)");
  }
  return url;
}

/**
 * Validates a Supabase access token (from email/password or Google sign-in on
 * the client) against the project's GoTrue user endpoint.
 */
export async function verifySupabaseToken(accessToken: string): Promise<SupabaseIdentity> {
  const response = await fetch(`${supabaseBase()}/auth/v1/user`, {
    headers: {
      apikey: ENV.supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error("Supabase session is invalid or expired");
  }

  const data = (await response.json()) as {
    id?: unknown;
    email?: unknown;
    user_metadata?: { full_name?: unknown; name?: unknown };
  };

  if (typeof data.id !== "string" || data.id.length === 0) {
    throw new Error("Supabase user response is missing an id");
  }

  const fullName =
    typeof data.user_metadata?.full_name === "string" ? data.user_metadata.full_name :
    typeof data.user_metadata?.name === "string" ? data.user_metadata.name : null;

  return {
    id: data.id,
    email: typeof data.email === "string" ? data.email : null,
    name: fullName,
  };
}
