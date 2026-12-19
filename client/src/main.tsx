import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { isChunkLoadError, reloadForNewBuild } from "./lib/chunkReload";
import { getDeviceId } from "./lib/device";
import { SESSION_STORAGE_KEY } from "./lib/session";
import { redirectAwayFromVercelHost } from "./lib/site";
import "./index.css";

redirectAwayFromVercelHost();

const queryClient = new QueryClient();

window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  reloadForNewBuild();
});

window.addEventListener("unhandledrejection", (event) => {
  const message = event.reason instanceof Error ? event.reason.message : String(event.reason ?? "");
  if (isChunkLoadError(message)) {
    event.preventDefault();
    reloadForNewBuild();
  }
});

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;
  if (window.location.pathname === "/signin") return;

  if (error.message !== UNAUTHED_ERR_MSG) return;

  const returnTo = window.location.pathname + window.location.search;
  window.location.assign(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      headers() {
        const headers: Record<string, string> = {};
        // Fallback for browsers that block third-party cookies: the app session
        // token is mirrored into sessionStorage and sent as a Bearer token.
        try {
          const token = sessionStorage.getItem(SESSION_STORAGE_KEY);
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {
          // sessionStorage unavailable
        }
        const deviceId = getDeviceId();
        if (deviceId) headers["x-device-id"] = deviceId;
        return headers;
      },
      fetch(input, init) {
        return globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
