import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '../../shared/const.js';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context.js";
import { isAccessBlocked, touchTrackedDevice, touchUserDevice } from "../devices.js";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;

export const BLOCKED_MESSAGE = "This device or network has been blocked. If you think this is a mistake, contact support@findmabuku.online.";

// Admins are exempt so an admin can never lock themselves out while blocking
// someone else on the same network.
const blockGuard = t.middleware(async ({ ctx, next }) => {
  if (ctx.user?.role === "admin") return next();
  const blocked = await isAccessBlocked({
    userId: ctx.user?.id ?? null,
    deviceId: ctx.deviceId,
    ip: ctx.ip,
  });
  if (blocked) {
    throw new TRPCError({ code: "FORBIDDEN", message: BLOCKED_MESSAGE });
  }
  return next();
});

// Registers any browser that reaches the API, guests included, so the admin
// device list shows unregistered visitors too. Signed-in requests also link the
// device to the account, so the Android app and pages left open across a deploy
// count the same as a web page load. Writes are throttled per device inside the
// helpers, so this costs one map lookup on most requests.
const registerDevice = t.middleware(({ ctx, next }) => {
  if (ctx.deviceId) {
    void touchTrackedDevice({
      deviceId: ctx.deviceId,
      ip: ctx.ip,
      ua: ctx.userAgent,
      model: ctx.deviceModel,
    }).catch(() => undefined);
    if (ctx.user) {
      void touchUserDevice({
        userId: ctx.user.id,
        deviceId: ctx.deviceId,
        ip: ctx.ip,
        ua: ctx.userAgent,
        model: ctx.deviceModel,
      }).catch(() => undefined);
    }
  }
  return next();
});

const baseProcedure = t.procedure.use(blockGuard).use(registerDevice);
export const publicProcedure = baseProcedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = baseProcedure.use(requireUser);

export const adminProcedure = baseProcedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
