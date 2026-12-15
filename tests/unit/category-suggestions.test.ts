import { expect, it } from "vitest";
import { normalizeMerchant, suggestCategory, CATEGORY_SAMPLE_LIMIT, type CategorySample } from "@/features/finance/category-suggestions";
const sample = (categoryId = "food", merchant = "Cafe 7"): CategorySample => ({ merchant, categoryId, categoryName: categoryId === "food" ? "Food" : "Groceries" });
it("normalizes Unicode, case and whitespace while preserving merchant punctuation and digits", () => {
  expect(normalizeMerchant("  ＣＡＦＥ\t 7 ")).toBe("cafe 7");
  expect(normalizeMerchant("Cafe-7")).not.toBe(normalizeMerchant("Cafe 7"));
  expect(normalizeMerchant("Cafe 8")).not.toBe(normalizeMerchant("Cafe 7"));
});
it("rejects invalid, empty and expanded over-limit input", () => {
  for (const value of [null, {}, [], 7, "", "  ", "---", "x".repeat(121), "㍿".repeat(40)]) expect(() => normalizeMerchant(value)).toThrow();
});
it("requires three matches and returns only the category and explanation", () => {
  expect(suggestCategory("Cafe 7", [sample(), sample()])).toBeNull();
  expect(suggestCategory("  CAFE 7 ", [sample(), sample(), sample()])).toEqual({ categoryId: "food", categoryName: "Food", explanation: "Based on your past expenses in PISO." });
});
it("uses exact 80 percent agreement and abstains on conflicts and ties", () => {
  expect(suggestCategory("Cafe 7", [...Array.from({ length: 4 }, () => sample()), sample("groceries")])?.categoryId).toBe("food");
  expect(suggestCategory("Cafe 7", [...Array.from({ length: 3 }, () => sample()), sample("groceries")])).toBeNull();
  expect(suggestCategory("Cafe 7", [...Array.from({ length: 3 }, () => sample()), ...Array.from({ length: 3 }, () => sample("groceries"))])).toBeNull();
});
it("ignores unknown merchants and invalid historic text, without changing the sample", () => {
  const rows = [sample(), sample(), sample(), sample("groceries", "Other store"), sample("groceries", "")];
  const before = structuredClone(rows);
  expect(suggestCategory("Unknown store", rows)).toBeNull();
  expect(suggestCategory("Cafe 7", rows)?.categoryId).toBe("food");
  expect(rows).toEqual(before);
});
it("never searches beyond the bounded recent sample", () => {
  const rows = [...Array.from({ length: CATEGORY_SAMPLE_LIMIT }, () => sample("groceries", "Other store")), sample(), sample(), sample()];
  expect(suggestCategory("Cafe 7", rows)).toBeNull();
});
