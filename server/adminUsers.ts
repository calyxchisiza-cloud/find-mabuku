import { ENV } from "./_core/env.js";
import { anonymizeUser, getUserByOpenId, getUserById, purgeUserData, upsertUser } from "./db.js";
import { sendAccountInviteEmail } from "./email.js";

function supabaseBase() {
  const url = ENV.supabaseUrl.replace(/\/+$/, "");
  if (!url || !ENV.supabaseAnonKey) throw new Error("Account sign-in is not configured yet.");
  return url;
}

export async function createUserAccount(input: { name: string; email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (input.password.length < 8) throw new Error("Use a password with at least 8 characters.");
  const response = await fetch(`${supabaseBase()}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: ENV.supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: input.password, data: name ? { full_name: name } : {} }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as {
    user?: { id?: string; identities?: unknown[] };
    access_token?: string;
    msg?: string;
    error_description?: string;
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    const message = data.msg || data.error_description || data.message || data.error || "Could not create the account.";
    throw new Error(message);
  }
  const openId = data.user?.id;
  if (!openId) throw new Error("Supabase did not return the new account.");
  if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists.");
  }
  await upsertUser({ openId, name: name || email.split("@")[0], email, loginMethod: "supabase-admin" });
  const local = await getUserByOpenId(openId);
  if (local) {
    await sendAccountInviteEmail({ email, name: name || local.name }).catch((error) =>
      console.warn("[Email] account invite:", error instanceof Error ? error.message : error),
    );
  }
  return {
    id: local?.id ?? null,
    email,
    needsConfirmation: !data.access_token,
    message: data.access_token
      ? "Account created. The learner can sign in with this password."
      : "Account created. The learner must confirm the email before signing in.",
  };
}

export async function deleteUserAccount(adminId: number, targetId: number) {
  if (adminId === targetId) throw new Error("You cannot delete the account you are signed in with.");
  const target = await getUserById(targetId);
  if (!target) throw new Error("User not found");
  if (ENV.ownerEmail && target.email?.toLowerCase() === ENV.ownerEmail.toLowerCase()) {
    throw new Error("The owner account cannot be deleted.");
  }

  if (ENV.supabaseServiceRoleKey) {
    const response = await fetch(`${ENV.supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/users/${encodeURIComponent(target.openId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ENV.supabaseServiceRoleKey}`, apikey: ENV.supabaseServiceRoleKey },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok && response.status !== 404) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Supabase could not delete the login (${response.status}). ${detail.slice(0, 200)}`);
    }
    await purgeUserData(targetId);
    return { mode: "deleted" as const, message: "Account and login deleted." };
  }

  await anonymizeUser(targetId);
  return {
    mode: "blocked" as const,
    message: "Account removed and blocked from signing in. Add SUPABASE_SERVICE_ROLE_KEY to erase the Supabase login completely.",
  };
}
