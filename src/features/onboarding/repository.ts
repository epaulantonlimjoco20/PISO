import "server-only";
import { getDb } from "@/lib/db";
import { parseCentavos } from "@/lib/money";
import { type SetupRepository, type SetupData, type Draft } from "./domain";
import { SetupError } from "./domain";

const date = (value: string) => value ? new Date(`${value}T00:00:00Z`) : null;
const amount = (value: string) => value ? parseCentavos(value) : null;

export const setupRepository: SetupRepository = {
  async transaction(ownerId, work) {
    const db = getDb();
    return db.$transaction(async tx => {
      // Serialize setup writes for this owner, including first-draft creation and retry.
      const owners=await tx.$queryRaw<Array<{id:string;deletionStartedAt:Date|null}>>`SELECT id,"deletionStartedAt" FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
      if(!owners.length||owners[0].deletionStartedAt)throw new SetupError("Your account is unavailable or deletion is in progress.",410);
      return work({
        async readDraft() {
          const draft = await tx.onboardingDraft.findUnique({ where: { userId: ownerId } });
          return draft ? { ...draft, payload: draft.payload as unknown as SetupData } satisfies Draft : null;
        },
        async writeDraft(draft) {
          const data = { payload: { ...draft.payload }, step: draft.step, version: draft.version, completed: draft.completed };
          await tx.onboardingDraft.upsert({ where: { userId: ownerId }, create: { userId: ownerId, ...data }, update: data });
        },
        async finalize(data) {
          const wallet = { name: data.walletName, type: data.walletType, openingBalanceCentavos: parseCentavos(data.openingBalance), includeInSpendable: data.walletType !== "SAVINGS" };
          const initialWallet = await tx.wallet.findUnique({ where: { userId_setupKey: { userId: ownerId, setupKey: "initial" } } });
          // Once created, the initial wallet is managed through audited financial services only.
          if (!initialWallet) await tx.wallet.create({ data: { userId: ownerId, setupKey: "initial", ...wallet } });
          else if (initialWallet.openingBalanceCentavos !== wallet.openingBalanceCentavos || initialWallet.name !== wallet.name || initialWallet.type !== wallet.type) throw new SetupError("Your wallet is now managed on the Wallets page. Keep its saved setup values here and use Wallets to edit or reconcile it.", 409);
          const schedule = { frequency: data.frequency, expectedAmountCentavos: amount(data.expectedAmount), nextExpectedDate: date(data.nextExpectedDate), recurrenceDays: data.frequency === "SEMIMONTHLY" ? [Number(data.firstPayday), Number(data.secondPayday)] : [] };
          await tx.incomeSchedule.upsert({ where: { userId: ownerId }, create: { userId: ownerId, ...schedule }, update: schedule });
          const plan = { priorities: data.priorities, periodStart: date(data.periodStart), periodEnd: date(data.periodEnd), nextIncomeDate: date(data.nextIncomeDate), plannedExpenseName: data.expenseName || null, plannedExpenseAmountCentavos: amount(data.expenseAmount), savingsGoalName: data.goalName || null, savingsGoalTargetCentavos: amount(data.goalAmount) };
          await tx.setupPlan.upsert({ where: { userId: ownerId }, create: { userId: ownerId, ...plan }, update: plan });
          // Set completion last; a failed wallet/schedule/plan write rolls the whole transaction back.
          const user = await tx.user.findUniqueOrThrow({ where: { id: ownerId }, select: { onboardedAt: true } });
          await tx.user.update({ where: { id: ownerId }, data: { onboardedAt: user.onboardedAt ?? new Date() } });
        },
      });
    });
  },
};
