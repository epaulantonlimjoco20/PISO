import { test } from "node:test";
import assert from "node:assert/strict";
import { emptySetup, validateSetup, validDate, localToday, persistSetup, SetupError, type Draft, type SetupData, type SetupRepository, type SetupTransaction } from "../../src/features/onboarding/domain.ts";
import { parseCentavos } from "../../src/lib/money/index.ts";

const complete = (): SetupData => ({ ...emptySetup, priorities: [], walletName: "Cash", openingBalance: "1234.56" });
type State = { draft: Draft | null; wallets: number; opening: bigint; onboarded: boolean; schedule: SetupData | null };
function memoryRepository() {
  const states = new Map<string, State>();
  let failWallet = false;
  let queue = Promise.resolve();
  const state = (id: string) => states.get(id) ?? { draft: null, wallets: 0, opening: 0n, onboarded: false, schedule: null };
  const repository: SetupRepository = {
    async transaction<T>(owner: string, work: (tx: SetupTransaction) => Promise<T>): Promise<T> {
      const prior = queue;
      let release!: () => void;
      queue = new Promise<void>(resolve => { release = resolve; });
      await prior;
      const next = structuredClone(state(owner));
      try {
        const result = await work({
          readDraft: async () => next.draft,
          writeDraft: async draft => { next.draft = structuredClone(draft); },
          finalize: async data => {
            if (failWallet) throw new Error("simulated database failure");
            next.wallets = 1; next.opening = parseCentavos(data.openingBalance); next.onboarded = true; next.schedule = data;
          },
        });
        states.set(owner, next); return result;
      } finally { release(); }
    },
  };
  return { repository, state, fail: () => { failWallet = true; } };
}

test("opening balances use exact integer centavos, including zero and large amounts", () => {
  for (const [input, expected] of [["0.00", 0n], ["0.29", 29n], ["1234.56", 123456n], ["9999999999999.99", 999999999999999n]] as const) {
    const { value, fields } = validateSetup({ ...complete(), openingBalance: input });
    assert.deepEqual(fields, {}); assert.equal(parseCentavos(value.openingBalance), expected);
  }
});
test("invalid financial inputs are rejected before persistence", () => {
  for (const openingBalance of ["-1", "1.234", "NaN", "Infinity", "1,000", "1e9", "", 10]) assert.ok(validateSetup({ ...complete(), openingBalance }).fields.openingBalance);
});
test("wallet name and type are required at the wallet step", () => {
  assert.ok(validateSetup({ ...complete(), walletName: " " }, 1).fields.walletName);
  assert.ok(validateSetup({ ...complete(), walletType: "ATTACK" }).fields.walletType);
  assert.deepEqual(validateSetup(emptySetup, 0).fields, {});
});
test("regular income requires a valid next expected date", () => {
  assert.ok(validateSetup({ ...complete(), frequency: "WEEKLY" }, 2).fields.nextExpectedDate);
  assert.ok(validateSetup({ ...complete(), frequency: "WEEKLY", nextExpectedDate: "2026-02-30" }, 2).fields.nextExpectedDate);
  assert.ok(validateSetup({ ...complete(), nextExpectedDate: "2026-10-01" }, 2, "2026-10-15").fields.nextExpectedDate);
  assert.deepEqual(validateSetup({ ...complete(), frequency: "WEEKLY", nextExpectedDate: "2026-10-16" }, 2, "2026-10-15").fields, {});
});
test("twice-monthly income accepts distinct configurable calendar dates", () => {
  const data = { ...complete(), frequency: "SEMIMONTHLY", firstPayday: "10", secondPayday: "25", nextExpectedDate: "2099-10-25" };
  assert.deepEqual(validateSetup(data).fields, {});
  assert.ok(validateSetup({ ...data, secondPayday: "10" }).fields.secondPayday);
  assert.ok(validateSetup({ ...data, firstPayday: "32" }).fields.firstPayday);
});
test("optional steps can be skipped and irregular income has no required date", () => {
  assert.deepEqual(validateSetup(complete()).fields, {});
  assert.deepEqual(validateSetup({ ...complete(), frequency: "IRREGULAR" }).fields, {});
});
test("plan fields require valid pairs, periods and positive targets", () => {
  assert.ok(validateSetup({ ...complete(), periodStart: "2026-10-15" }).fields.periodEnd);
  assert.ok(validateSetup({ ...complete(), periodStart: "2026-10-16", periodEnd: "2026-10-15" }).fields.periodEnd);
  assert.ok(validateSetup({ ...complete(), expenseName: "Rent" }).fields.expenseAmount);
  assert.ok(validateSetup({ ...complete(), goalName: "Laptop", goalAmount: "0" }).fields.goalAmount);
  assert.ok(validateSetup({ ...complete(), priorities: ["inject"] }).fields.priorities);
});
test("dates reject overflow and use Manila calendar boundaries", () => {
  assert.equal(validDate("2028-02-29"), true); assert.equal(validDate("2026-02-29"), false);
  assert.equal(localToday(new Date("2026-10-15T16:01:00Z")), "2026-10-16");
});
test("unauthenticated setup is rejected without calling persistence", async () => {
  const memory = memoryRepository();
  await assert.rejects(persistSetup(memory.repository, null, complete(), 0, 5, true), (error: unknown) => error instanceof SetupError && error.status === 401);
});
test("interrupted onboarding resumes saved progress without creating a wallet", async () => {
  const memory = memoryRepository();
  const draft = await persistSetup(memory.repository, "ana", complete(), 0, 2, false);
  assert.equal(draft.step, 2); assert.equal(memory.state("ana").draft?.payload.walletName, "Cash");
  assert.equal(memory.state("ana").wallets, 0); assert.equal(memory.state("ana").onboarded, false);
  const final = await persistSetup(memory.repository, "ana", draft.payload, draft.version, 5, true);
  assert.equal(final.completed, true); assert.equal(memory.state("ana").opening, 123456n);
});
test("going back retains entered values and editing final setup updates one wallet", async () => {
  const memory = memoryRepository();
  const draft = await persistSetup(memory.repository, "ana", complete(), 0, 2, false);
  const back = await persistSetup(memory.repository, "ana", draft.payload, 1, 1, false);
  const done = await persistSetup(memory.repository, "ana", { ...back.payload, walletName: "GCash" }, 2, 5, true);
  await persistSetup(memory.repository, "ana", { ...done.payload, walletName: "Maya" }, 3, 5, true);
  assert.equal(memory.state("ana").wallets, 1); assert.equal(memory.state("ana").draft?.payload.walletName, "Maya");
});
test("duplicate and concurrent completion is idempotent", async () => {
  const memory = memoryRepository(); const input = complete();
  const [first, second] = await Promise.all([persistSetup(memory.repository, "ana", input, 0, 5, true), persistSetup(memory.repository, "ana", input, 0, 5, true)]);
  assert.deepEqual(first, second); assert.equal(memory.state("ana").wallets, 1); assert.equal(second.version, 1);
});
test("stale submissions cannot overwrite newer saved setup", async () => {
  const memory = memoryRepository(); await persistSetup(memory.repository, "ana", complete(), 0, 2, false);
  await assert.rejects(persistSetup(memory.repository, "ana", { ...complete(), walletName: "stale" }, 0, 2, false), (error: unknown) => error instanceof SetupError && error.status === 409);
  assert.equal(memory.state("ana").draft?.payload.walletName, "Cash");
});
test("wallet failure rolls back onboarding completion", async () => {
  const memory = memoryRepository(); memory.fail();
  await assert.rejects(persistSetup(memory.repository, "ana", complete(), 0, 5, true));
  assert.equal(memory.state("ana").onboarded, false); assert.equal(memory.state("ana").wallets, 0); assert.equal(memory.state("ana").draft, null);
});
test("expected income and optional plans never increase opening balances", async () => {
  const memory = memoryRepository();
  await persistSetup(memory.repository, "ana", { ...complete(), expectedAmount: "10000", expenseName: "Rent", expenseAmount: "200", goalName: "Laptop", goalAmount: "50000" }, 0, 5, true);
  assert.equal(memory.state("ana").opening, 123456n);
});
test("two accounts remain separate and submitted user IDs are ignored", async () => {
  const memory = memoryRepository();
  await persistSetup(memory.repository, "ana", { ...complete(), userId: "bea" }, 0, 5, true);
  assert.equal(memory.state("bea").wallets, 0);
  await persistSetup(memory.repository, "bea", { ...complete(), walletName: "Bea cash", openingBalance: "4.20" }, 0, 5, true);
  assert.equal(memory.state("ana").opening, 123456n); assert.equal(memory.state("bea").opening, 420n);
  assert.equal(Object.hasOwn(memory.state("ana").draft!.payload, "userId"), false);
});
test("malformed progress and client financial types are rejected", async () => {
  const memory = memoryRepository();
  for (const version of [-1, "0", NaN]) await assert.rejects(persistSetup(memory.repository, "ana", complete(), version, 5, true));
  await assert.rejects(persistSetup(memory.repository, "ana", complete(), 0, 6, true));
  await assert.rejects(persistSetup(memory.repository, "ana", { ...complete(), openingBalance: {} }, 0, 5, true));
});

test("back navigation can retain invalid edits without creating financial records", async () => {
  const memory = memoryRepository();
  const draft = await persistSetup(memory.repository, "ana", { ...complete(), openingBalance: "unfinished", nextExpectedDate: "2020-01-01" }, 0, 0, false, "2026-10-15", true);
  assert.equal(draft.payload.openingBalance, "unfinished"); assert.equal(memory.state("ana").wallets, 0);
  await assert.rejects(persistSetup(memory.repository, "ana", draft.payload, 1, 5, true, "2026-10-15"));
});
test("resumed users can reach and repair an income date that has passed", () => {
  const payload = { ...complete(), frequency: "WEEKLY", nextExpectedDate: "2026-10-01" };
  assert.deepEqual(validateSetup(payload, 1, "2026-10-15").fields, {});
  assert.ok(validateSetup(payload, 2, "2026-10-15").fields.nextExpectedDate);
});
test("completion screen requires an atomic finalization request", async () => {
  const memory = memoryRepository();
  await assert.rejects(persistSetup(memory.repository, "ana", complete(), 0, 5, false));
  await assert.rejects(persistSetup(memory.repository, "ana", complete(), 0, 4, true));
  await assert.rejects(persistSetup(memory.repository, "ana", complete(), 0, 5, true, "2026-10-15", true));
  assert.equal(memory.state("ana").onboarded, false);
});
