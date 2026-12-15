import { expect, it } from "vitest";
import { csvCell, transactionCsv } from "@/features/finance/csv";
import { historyFilters } from "@/features/finance/filters";
it("quotes commas, quotes, newlines and guards spreadsheet formula injection", () => {
  expect(csvCell('Hello, "world"\nnext')).toBe('"Hello, ""world""\nnext"');
  for (const input of ["=SUM(1,2)", "+command", "-command", "@SUM(A1)", "\t=malicious", "\r\n +formula"]) expect(csvCell(input).startsWith('"\'')).toBe(true);
});
it("exports UTF-8 exact decimal amounts and all defined columns", () => {
  const csv = transactionCsv([{ occurredAt: "2026-10-15", type: "EXPENSE", categoryName: "Food", walletName: "Cash", destinationWalletName: null, amountCentavos: "14529", merchant: "=evil()", note: 'Note, "quoted"' }]);
  expect(csv.startsWith("\uFEFF")).toBe(true); expect(csv).toContain('"-145.29"'); expect(csv).toContain('"\'=evil()"'); expect(csv).toContain('"Destination wallet"');
});
it("validates server-side filter IDs, dates, sort and bounded pagination", () => {
  for (const input of [{ wallet: "foreign invalid" }, { start: "2026-02-30" }, { start: "2026-10-16", end: "2026-10-15" }, { page: "0" }, { page: "10001" }, { type: "SQL" }, { sort: "bad" }]) expect(() => historyFilters(input)).toThrow();
  expect(historyFilters({ search: " coffee ", page: "2", sort: "oldest" })).toMatchObject({ search: "coffee", page: 2, sort: "oldest" });
});
