// Settlement and withdrawal flows against an in-memory stand-in for the
// database. PayChangu and email are mocked, so nothing leaves the machine.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";

type Row = Record<string, any>;
type Tables = Record<string, Row[]>;

const dialect = new MySqlDialect();

/** Reads the `table`.`column` = ? parts of a drizzle condition (AND only). */
function matcher(condition: SQL | undefined): (row: Row) => boolean {
  if (!condition) return () => true;
  const { sql, params } = dialect.sqlToQuery(condition);
  const columns = [...sql.matchAll(/`\w+`\.`(\w+)` = \?/g)].map((match) => match[1]);
  return (row) => columns.every((column, index) => row[column] === params[index]);
}

function createFakeDb(initial: Tables) {
  let tables: Tables = structuredClone(initial);
  const ids: Record<string, number> = {};

  function select() {
    let table = "";
    let filter: (row: Row) => boolean = () => true;
    const builder: any = {
      from(t: any) { table = getTableName(t); return builder; },
      where(condition: SQL) { filter = matcher(condition); return builder; },
      for() { return builder; },
      limit() { return builder; },
      orderBy() { return builder; },
      then(resolve: (rows: Row[]) => unknown, reject: (error: unknown) => unknown) {
        return Promise.resolve((tables[table] ?? []).filter(filter).map((row) => ({ ...row }))).then(resolve, reject);
      },
    };
    return builder;
  }

  const db: any = {
    select,
    update(t: any) {
      const table = getTableName(t);
      let values: Row = {};
      const builder: any = {
        set(v: Row) { values = v; return builder; },
        where(condition: SQL) {
          const match = matcher(condition);
          let affectedRows = 0;
          for (const row of tables[table] ?? []) {
            if (match(row)) { Object.assign(row, values); affectedRows++; }
          }
          return Promise.resolve([{ affectedRows }]);
        },
      };
      return builder;
    },
    insert(t: any) {
      const table = getTableName(t);
      return {
        values(v: Row) {
          ids[table] = (ids[table] ?? 100) + 1;
          (tables[table] ??= []).push({ id: ids[table], ...v });
          return Promise.resolve([{ insertId: ids[table] }]);
        },
      };
    },
    async execute(query: SQL) {
      const { sql, params } = dialect.sqlToQuery(query);
      if (/INSERT IGNORE INTO wallets/i.test(sql)) {
        const userId = params[0];
        tables.wallets ??= [];
        if (!tables.wallets.some((wallet) => wallet.userId === userId)) tables.wallets.push({ userId, balanceMwk: params[1] ?? 0 });
      }
      return [{ affectedRows: 0 }];
    },
    async transaction(fn: (tx: any) => Promise<unknown>) {
      const snapshot = structuredClone(tables);
      try {
        return await fn(db);
      } catch (error) {
        tables = snapshot; // roll back like MySQL would
        throw error;
      }
    },
  };
  return { db, tables: () => tables };
}

let fake: ReturnType<typeof createFakeDb>;

vi.mock("./db.js", () => ({ getDb: async () => fake.db }));

const paychangu = vi.hoisted(() => ({
  verifyMobileMoneyCharge: vi.fn(),
  initiateMobileMoneyPayout: vi.fn(),
  initiateMobileMoneyCharge: vi.fn(),
}));
vi.mock("./paychangu.js", async (importOriginal) => ({ ...(await importOriginal<object>()), ...paychangu }));

vi.mock("./email.js", () => {
  const ok = vi.fn(async () => undefined);
  return {
    sendListingLive: ok, sendListingRemoved: ok, sendPurchaseReceipt: ok, sendSaleNotice: ok,
    sendSubscriptionReceipt: ok, sendSupportThanks: ok, sendTopupReceipt: ok, sendWithdrawalFailed: ok,
    sendWithdrawalRejected: ok, sendWithdrawalRequested: ok, sendWithdrawalUpdate: ok,
  };
});
vi.mock("./discounts.js", () => ({ quoteDiscount: vi.fn(), releaseDiscount: vi.fn(async () => undefined), reserveDiscount: vi.fn() }));
vi.mock("./settings.js", () => ({ getPlanPrices: vi.fn(async () => ({ plus: 5000, developer: 15000 })) }));

const { settlePayment, handleWebhookCharge, approveWithdrawal, rejectWithdrawal, requestWithdrawal } = await import("./marketplace.js");

const success = { state: "success" as const, message: "Paid", providerRef: "TX1", raw: null };
const failed = { state: "failed" as const, message: "Declined by customer", providerRef: "TX1", raw: null };
const pending = { state: "pending" as const, message: "Waiting", providerRef: null, raw: null };

function payment(overrides: Row = {}): Row {
  return { id: 1, userId: 7, purpose: "wallet_topup", plan: null, amountMwk: 2000, chargeId: "FMT-7-a", status: "pending", operatorRef: "airtel", phone: "0991234567", note: null, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("settlePayment", () => {
  it("credits the wallet once for a successful top-up", async () => {
    fake = createFakeDb({ payments: [payment()], wallets: [{ userId: 7, balanceMwk: 500 }], walletTransactions: [], users: [] });
    const outcome = await settlePayment("FMT-7-a", success);
    expect(outcome).toMatchObject({ settled: true, purpose: "wallet_topup" });
    expect(fake.tables().wallets[0].balanceMwk).toBe(2500);
    expect(fake.tables().payments[0].status).toBe("success");
    expect(fake.tables().walletTransactions).toHaveLength(1);
  });

  it("ignores a repeated success (duplicate webhook or polling)", async () => {
    fake = createFakeDb({ payments: [payment()], wallets: [{ userId: 7, balanceMwk: 0 }], walletTransactions: [], users: [] });
    await settlePayment("FMT-7-a", success);
    const second = await settlePayment("FMT-7-a", success);
    expect(second).toMatchObject({ settled: false, reason: "already-settled" });
    expect(fake.tables().wallets[0].balanceMwk).toBe(2000);
    expect(fake.tables().walletTransactions).toHaveLength(1);
  });

  it("records the failure reason and credits nothing", async () => {
    fake = createFakeDb({ payments: [payment()], wallets: [{ userId: 7, balanceMwk: 0 }], walletTransactions: [], users: [] });
    const outcome = await settlePayment("FMT-7-a", failed);
    expect(outcome).toMatchObject({ settled: false, reason: "failed" });
    expect(fake.tables().payments[0]).toMatchObject({ status: "failed", failureReason: "Declined by customer" });
    expect(fake.tables().wallets[0].balanceMwk).toBe(0);
  });

  it("leaves a pending payment pending", async () => {
    fake = createFakeDb({ payments: [payment()], wallets: [], walletTransactions: [], users: [] });
    const outcome = await settlePayment("FMT-7-a", pending);
    expect(outcome).toMatchObject({ settled: false, reason: "pending" });
    expect(fake.tables().payments[0].status).toBe("pending");
  });

  it("does not let a late failure undo a settled payment", async () => {
    fake = createFakeDb({ payments: [payment({ status: "success" })], wallets: [{ userId: 7, balanceMwk: 2000 }], walletTransactions: [], users: [] });
    const outcome = await settlePayment("FMT-7-a", failed);
    expect(outcome).toMatchObject({ settled: false, reason: "already-settled" });
    expect(fake.tables().payments[0].status).toBe("success");
  });

  it("starts a Plus subscription for a subscription payment", async () => {
    fake = createFakeDb({ payments: [payment({ purpose: "subscription", plan: "plus", chargeId: "FMS-7-a" })], subscriptions: [], wallets: [], walletTransactions: [], users: [] });
    await settlePayment("FMS-7-a", success);
    const [sub] = fake.tables().subscriptions;
    expect(sub).toMatchObject({ userId: 7, plan: "plus", lastPaymentId: 1 });
    expect(sub.currentPeriodEnd.getTime()).toBeGreaterThan(Date.now());
  });

  it("settles support gifts without touching wallets", async () => {
    fake = createFakeDb({ payments: [payment({ purpose: "support", userId: 0, chargeId: "FMG-0-a" })], wallets: [], walletTransactions: [], users: [] });
    const outcome = await settlePayment("FMG-0-a", success);
    expect(outcome).toMatchObject({ settled: true, purpose: "support" });
    expect(fake.tables().wallets).toHaveLength(0);
  });
});

describe("handleWebhookCharge", () => {
  it("trusts PayChangu's verify call, not the webhook body", async () => {
    fake = createFakeDb({ payments: [payment()], wallets: [{ userId: 7, balanceMwk: 0 }], walletTransactions: [], users: [] });
    paychangu.verifyMobileMoneyCharge.mockResolvedValue(failed);
    await handleWebhookCharge("FMT-7-a");
    expect(paychangu.verifyMobileMoneyCharge).toHaveBeenCalledWith("FMT-7-a");
    expect(fake.tables().payments[0].status).toBe("failed");
    expect(fake.tables().wallets[0].balanceMwk).toBe(0);
  });
});

describe("withdrawals", () => {
  const user = { id: 7, email: null, name: "Chikondi" };

  function withdrawalDb(balance: number, withdrawals: Row[] = []) {
    return createFakeDb({
      wallets: [{ userId: 7, balanceMwk: balance }],
      walletTransactions: [],
      withdrawals,
      users: [{ id: 7, email: null, name: "Chikondi" }],
    });
  }

  it("debits the wallet when a withdrawal is requested", async () => {
    fake = withdrawalDb(10000);
    await requestWithdrawal(user, { amountMwk: 6000, operator: "airtel", phone: "0991234567" });
    expect(fake.tables().wallets[0].balanceMwk).toBe(4000);
    expect(fake.tables().withdrawals[0]).toMatchObject({ status: "requested", amountMwk: 6000 });
  });

  it("refuses a withdrawal larger than the balance and changes nothing", async () => {
    fake = withdrawalDb(5000);
    await expect(requestWithdrawal(user, { amountMwk: 8000, operator: "airtel", phone: "0991234567" })).rejects.toThrow(/balance is too low/);
    expect(fake.tables().wallets[0].balanceMwk).toBe(5000);
    expect(fake.tables().withdrawals).toHaveLength(0);
  });

  it("marks an approved payout as paid", async () => {
    fake = withdrawalDb(0, [{ id: 3, userId: 7, amountMwk: 3000, operatorRef: "airtel", phone: "0991234567", status: "requested" }]);
    paychangu.initiateMobileMoneyPayout.mockResolvedValue(success);
    const result = await approveWithdrawal(3, 1);
    expect(result.status).toBe("paid");
    expect(fake.tables().withdrawals[0].status).toBe("paid");
    expect(fake.tables().wallets[0].balanceMwk).toBe(0);
  });

  it("refunds the wallet when the payout fails", async () => {
    fake = withdrawalDb(0, [{ id: 3, userId: 7, amountMwk: 3000, operatorRef: "airtel", phone: "0991234567", status: "requested" }]);
    paychangu.initiateMobileMoneyPayout.mockResolvedValue(failed);
    await expect(approveWithdrawal(3, 1)).rejects.toThrow(/Declined/);
    expect(fake.tables().withdrawals[0].status).toBe("failed");
    expect(fake.tables().wallets[0].balanceMwk).toBe(3000);
  });

  it("pays out only once when two admins approve at the same time", async () => {
    fake = withdrawalDb(0, [{ id: 3, userId: 7, amountMwk: 3000, operatorRef: "airtel", phone: "0991234567", status: "requested" }]);
    paychangu.initiateMobileMoneyPayout.mockResolvedValue(success);
    const results = await Promise.allSettled([approveWithdrawal(3, 1), approveWithdrawal(3, 2)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(paychangu.initiateMobileMoneyPayout).toHaveBeenCalledTimes(1);
  });

  it("does not refund a withdrawal that is already being paid", async () => {
    fake = withdrawalDb(0, [{ id: 3, userId: 7, amountMwk: 3000, operatorRef: "airtel", phone: "0991234567", status: "requested" }]);
    paychangu.initiateMobileMoneyPayout.mockResolvedValue(pending);
    const results = await Promise.allSettled([approveWithdrawal(3, 1), rejectWithdrawal(3, 2, "dup")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const paidOut = paychangu.initiateMobileMoneyPayout.mock.calls.length;
    const refunded = fake.tables().wallets[0].balanceMwk;
    expect(paidOut === 1 ? refunded : 0).toBe(0); // never both
  });

  it("refunds the wallet when an admin rejects", async () => {
    fake = withdrawalDb(0, [{ id: 3, userId: 7, amountMwk: 3000, operatorRef: "airtel", phone: "0991234567", status: "requested" }]);
    await rejectWithdrawal(3, 1, "Wrong number");
    expect(fake.tables().withdrawals[0]).toMatchObject({ status: "rejected", note: "Wrong number" });
    expect(fake.tables().wallets[0].balanceMwk).toBe(3000);
  });
});
