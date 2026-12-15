import { parseCentavos } from "../../lib/money/index.ts";

export const walletTypes = { CASH: "Cash", EWALLET: "E-wallet", BANK: "Bank", SAVINGS: "Savings", CUSTOM: "Other" } as const;
export const frequencies = { WEEKLY: "Weekly", BIWEEKLY: "Every two weeks", SEMIMONTHLY: "Twice a month", MONTHLY: "Monthly", IRREGULAR: "Irregular income", MANUAL: "I prefer to set this manually" } as const;
export const priorityOptions = ["Control daily spending", "Track expenses", "Save for something", "Prepare for bills", "Manage an allowance", "Manage a salary", "Understand spending habits"];
export type SetupData = {
  walletName: string; walletType: keyof typeof walletTypes; openingBalance: string;
  frequency: keyof typeof frequencies; nextExpectedDate: string; expectedAmount: string; firstPayday: string; secondPayday: string;
  priorities: string[]; periodStart: string; periodEnd: string; nextIncomeDate: string;
  expenseName: string; expenseAmount: string; goalName: string; goalAmount: string;
};
export const emptySetup: SetupData = { walletName: "", walletType: "CASH", openingBalance: "0.00", frequency: "MANUAL", nextExpectedDate: "", expectedAmount: "", firstPayday: "15", secondPayday: "30", priorities: [], periodStart: "", periodEnd: "", nextIncomeDate: "", expenseName: "", expenseAmount: "", goalName: "", goalAmount: "" };

export function localToday(now = new Date(), timezone = "Asia/Manila") {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (name: string) => parts.find(p => p.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function validDate(value: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validateSetup(raw: unknown, throughStep = 4, today = localToday()) {
  const fields: Record<string, string> = {};
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const value: SetupData = { ...emptySetup, priorities: [] };
  for (const key of Object.keys(emptySetup) as Array<keyof SetupData>) {
    if (key === "priorities") continue;
    const item = record[key];
    if (item !== undefined && typeof item !== "string") fields[key] = "Enter a valid value.";
    else if (typeof item === "string") {
      Object.assign(value, { [key]: item.trim() });
      if (item.length > 80) fields[key] = "Use no more than 80 characters.";
    }
  }
  if (!Object.hasOwn(walletTypes, value.walletType)) fields.walletType = "Choose a wallet type.";
  if (!Object.hasOwn(frequencies, value.frequency)) fields.frequency = "Choose an income frequency.";
  if (record.priorities !== undefined && (!Array.isArray(record.priorities) || record.priorities.some(p => typeof p !== "string" || !priorityOptions.includes(p)))) fields.priorities = "Choose priorities from the list.";
  else if (Array.isArray(record.priorities)) value.priorities = [...new Set(record.priorities as string[])];
  for (const key of ["walletName", "expenseName", "goalName"] as const) if (value[key].length > 80) fields[key] = "Use no more than 80 characters.";
  for (const key of ["openingBalance", "expectedAmount", "expenseAmount", "goalAmount"] as const) {
    const requiredStep = key === "openingBalance" ? 1 : key === "expectedAmount" ? 2 : 4;
    if (throughStep < requiredStep) continue;
    if (!value[key] && key !== "openingBalance") continue;
    try { const amount = parseCentavos(value[key]); if ((key === "expenseAmount" || key === "goalAmount") && amount === 0n) fields[key] = "Enter an amount greater than zero."; }
    catch { fields[key] = "Enter a non-negative peso amount with up to two decimals and no commas."; }
  }
  for (const key of ["nextExpectedDate", "periodStart", "periodEnd", "nextIncomeDate"] as const) {
    if (throughStep < (key === "nextExpectedDate" ? 2 : 4)) continue;
    if (value[key] && !validDate(value[key])) fields[key] = "Choose a valid calendar date.";
    if ((key === "nextExpectedDate" || key === "nextIncomeDate") && value[key] && value[key] < today) fields[key] = "Choose today or a future date.";
  }
  if (throughStep >= 1 && !value.walletName) fields.walletName = "Give your wallet a name.";
  if (throughStep >= 2) {
    if (!["MANUAL", "IRREGULAR"].includes(value.frequency) && !value.nextExpectedDate) fields.nextExpectedDate = "Choose your next expected income date.";
    if (value.frequency === "SEMIMONTHLY") {
      if (!/^(?:[1-9]|[12]\d|3[01])$/.test(value.firstPayday)) fields.firstPayday = "Choose a day from 1 to 31.";
      if (!/^(?:[1-9]|[12]\d|3[01])$/.test(value.secondPayday) || Number(value.secondPayday) <= Number(value.firstPayday)) fields.secondPayday = "Choose a later day from 1 to 31.";
    }
  }
  if (throughStep >= 4) {
    if (!!value.periodStart !== !!value.periodEnd) fields.periodEnd = "Choose both the start and end of your period.";
    if (value.periodStart && value.periodEnd && value.periodEnd < value.periodStart) fields.periodEnd = "End your period on or after its start.";
    if (!!value.expenseName !== !!value.expenseAmount) fields.expenseAmount = "Add both a planned expense name and amount, or leave both blank.";
    if (!!value.goalName !== !!value.goalAmount) fields.goalAmount = "Add both a goal name and target, or leave both blank.";
  }
  return { value, fields };
}

export type Draft = { payload: SetupData; step: number; version: number; completed: boolean };
export class SetupError extends Error {
  status: number;
  fields?: Record<string, string>;
  constructor(message: string, status = 400, fields?: Record<string, string>) { super(message); this.status = status; this.fields = fields; }
}
export type SetupTransaction = {
  readDraft(): Promise<Draft | null>;
  writeDraft(draft: Draft): Promise<void>;
  finalize(data: SetupData): Promise<void>;
};
export type SetupRepository = { transaction<T>(ownerId: string, work: (tx: SetupTransaction) => Promise<T>): Promise<T> };
export async function persistSetup(repository: SetupRepository, authenticatedOwner: string | null, raw: unknown, version: unknown, step: unknown, finish: unknown, today = localToday(), back: unknown = false) {
  if (!authenticatedOwner) throw new SetupError("Please log in again.", 401);
  if (!Number.isSafeInteger(version) || (version as number) < 0 || !Number.isInteger(step) || (step as number) < 0 || (step as number) > 5 || typeof finish !== "boolean" || typeof back !== "boolean" || (step === 5) !== finish || (finish && back)) throw new SetupError("Reload your setup and try again.");
  const { value, fields } = validateSetup(raw, finish ? 4 : back ? -1 : Math.max(0, (step as number) - 1), today);
  if (Object.keys(fields).length) throw new SetupError("Please check your setup details.", 400, fields);
  return repository.transaction(authenticatedOwner, async tx => {
    const previous = await tx.readDraft();
    if (finish && previous?.completed && previous.version === (version as number) + 1 && JSON.stringify(previous.payload) === JSON.stringify(value)) return previous;
    if ((previous?.version ?? 0) !== version) throw new SetupError("Your setup changed in another tab. Reload to continue with the latest saved details.", 409);
    const draft: Draft = { payload: value, step: finish ? 5 : step as number, version: (version as number) + 1, completed: finish };
    if (finish) await tx.finalize(value);
    await tx.writeDraft(draft);
    return draft;
  });
}
