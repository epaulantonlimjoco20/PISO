import { FinanceError, uuidPattern, validDate } from "./domain.ts";
export type HistoryFilters = { search: string; wallet: string; category: string; type: string; start: string; end: string; sort: string; page: number };
export function historyFilters(input: Record<string, unknown>): HistoryFilters {
  const string = (key: string) => typeof input[key] === "string" ? (input[key] as string).trim() : "";
  const search = string("search"); const wallet = string("wallet"); const category = string("category");
  const start = string("start"); const end = string("end"); const type = string("type"); const sort = string("sort") || "newest";
  if (search.length > 120) throw new FinanceError("Keep searches under 120 characters.");
  for (const value of [wallet, category]) if (value && !uuidPattern.test(value)) throw new FinanceError("Choose a valid filter.");
  if ((start && !validDate(start)) || (end && !validDate(end)) || (start && end && end < start)) throw new FinanceError("Choose a valid date range.");
  if (type && !["INCOME", "EXPENSE", "TRANSFER", "ADJUSTMENT"].includes(type)) throw new FinanceError("Choose a valid transaction type.");
  if (!["newest", "oldest", "amount-high", "amount-low"].includes(sort)) throw new FinanceError("Choose a valid sort order.");
  const page = Number(string("page") || 1);
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw new FinanceError("Choose a page between 1 and 10000.");
  return { search, wallet, category, start, end, type, sort, page };
}
export function historyQuery(filters: HistoryFilters, page = filters.page) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page })) if (value && key !== "page") query.set(key, String(value));
  query.set("page", String(page)); return query.toString();
}
