import { systemRouter } from "./_core/systemRouter.js";
import { router } from "./_core/trpc.js";
import { accountRoutes } from "./routes/account.js";
import { libraryRoutes } from "./routes/library.js";
import { aiRoutes } from "./routes/ai.js";
import { moneyRoutes } from "./routes/money.js";
import { developerRoutes } from "./routes/developer.js";
import { adminRoutes } from "./routes/admin.js";

// Procedures live in server/routes/, one file per area. The router keys (and so
// every client call path such as trpc.ai.studyPack) are unchanged.
export const appRouter = router({
  system: systemRouter,
  ...accountRoutes,
  ...libraryRoutes,
  ...aiRoutes,
  ...moneyRoutes,
  ...developerRoutes,
  ...adminRoutes,
});

export type AppRouter = typeof appRouter;
