import { useEffect } from "react";
import { trpc } from "@/lib/trpc";

/**
 * Keeps the app session in sync with Supabase Auth: picks up a session on
 * load (including the Google redirect back to /signin) and mirrors any
 * refreshed access token into our long-lived session.
 *
 * supabase-js is imported on demand so it stays out of the first bundle;
 * nothing on screen waits for it.
 */
export function AuthSync() {
  const utils = trpc.useUtils();

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void (async () => {
      const { authConfigured, exchangeSupabaseSession, supabase } = await import("@/lib/supabase");
      if (cancelled || !authConfigured()) return;

      const sync = async (accessToken: string | undefined) => {
        if (!accessToken || cancelled) return;
        try {
          await exchangeSupabaseSession(accessToken);
          await utils.auth.me.invalidate();
        } catch (error) {
          console.error("[Auth] Session sync failed", error);
        }
      };

      const client = supabase();
      const session = await client.auth.getSession();
      if (cancelled) return;
      void sync(session.data.session?.access_token);

      const { data } = client.auth.onAuthStateChange((_event, next) => {
        void sync(next?.access_token);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    })().catch((error) => console.error("[Auth] Session check failed", error));

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [utils]);

  return null;
}
