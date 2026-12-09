import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema.js";
import { sdk } from "./sdk.js";
import { clientIp, readDeviceId, readDeviceModel, userAgentOf } from "./requestMeta.js";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  deviceId: string;
  deviceModel: string;
  ip: string;
  userAgent: string;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    deviceId: readDeviceId(opts.req),
    deviceModel: readDeviceModel(opts.req),
    ip: clientIp(opts.req),
    userAgent: userAgentOf(opts.req),
  };
}
