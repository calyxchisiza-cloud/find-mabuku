import { trpc } from "@/lib/trpc";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useMemo } from "react";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(options?: UseAuthOptions) {
  const { redirectOnUnauthenticated = false, redirectPath } = options ?? {};
  const utils = trpc.useUtils();

  const meQuery = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
    },
  });

  const logout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch (error: unknown) {
      if (
        error instanceof TRPCClientError &&
        error.data?.code === "UNAUTHORIZED"
      ) {
        return;
      }
      throw error;
    } finally {
      // supabase-js only loads when someone actually signs out.
      const { signOutEverywhere } = await import("@/lib/supabase").catch(() => ({ signOutEverywhere: async () => undefined }));
      await signOutEverywhere().catch(() => undefined);
      utils.auth.me.setData(undefined, null);
      await utils.auth.me.invalidate();
    }
  }, [logoutMutation, utils]);

  const state = useMemo(() => {
    return {
      user: meQuery.data ?? null,
      loading: meQuery.isLoading || logoutMutation.isPending,
      error: meQuery.error ?? logoutMutation.error ?? null,
      isAuthenticated: Boolean(meQuery.data),
    };
  }, [
    meQuery.data,
    meQuery.error,
    meQuery.isLoading,
    logoutMutation.error,
    logoutMutation.isPending,
  ]);

  useEffect(() => {
    if (!redirectOnUnauthenticated) return;
    if (meQuery.isLoading || logoutMutation.isPending) return;
    if (state.user) return;
    if (typeof window === "undefined") return;
    if (redirectPath && window.location.pathname === redirectPath) return;

    if (redirectPath) {
      window.location.assign(redirectPath);
      return;
    }
    const returnTo = window.location.pathname + window.location.search;
    window.location.assign(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
  }, [
    redirectOnUnauthenticated,
    redirectPath,
    logoutMutation.isPending,
    meQuery.isLoading,
    state.user,
  ]);

  // Signing in from the mobile app does not set the web's fm_sub cookie, so a
  // subscriber would still see ads here. Ask the server once, then reload if the
  // plan is active so the ad gate in index.html sees the cookie.
  useEffect(() => {
    if (!state.user || typeof window === "undefined") return;
    if (/(^|;\s*)fm_sub=1(;|$)/.test(document.cookie)) return;
    try {
      if (window.sessionStorage.getItem("fm_sub_checked")) return;
      window.sessionStorage.setItem("fm_sub_checked", "1");
    } catch {
      // Private mode can block storage; the request below is still harmless.
    }
    void fetch("/api/subscription/flag", { credentials: "include" })
      .then((response) => response.json())
      .then((data: { active?: boolean } | null) => {
        if (data?.active) window.location.reload();
      })
      .catch(() => undefined);
  }, [state.user]);

  return {
    ...state,
    refresh: () => meQuery.refetch(),
    logout,
  };
}
