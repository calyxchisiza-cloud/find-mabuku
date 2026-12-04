import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { authConfigured, exchangeSupabaseSession, supabase } from "@/lib/supabase";

/**
 * Keeps the app session in sync with Supabase Auth: picks up a session on
 * load (including the Google redirect back to /signin) and mirrors any
 * refreshed access token into our long-lived session.
 */
export function AuthSync() {
  const utils = trpc.useUtils();

  useEffect(() => {
    if (!authConfigured()) return;

    let cancelled = false;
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
    void client.auth.getSession().then(({ data }) => {
      void sync(data.session?.access_token);
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      void sync(session?.access_token);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [utils]);

  return null;
}
