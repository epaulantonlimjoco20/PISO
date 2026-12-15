import { test } from "node:test";
import assert from "node:assert/strict";
import { previewTransactions, previewWallets, previewTotals, previewBills, previewGoals, previewBudgets } from "../../src/features/preview/data.ts";
import { divideCentavos } from "../../src/lib/money/index.ts";

test("sample wallet totals remain consistent with example history",()=>{
  const opening=previewWallets.reduce((s,w)=>s+w.opening,0n);
  const movements=previewTransactions.reduce((s,t)=>s+(t.type==="income"?t.amount:-t.amount),0n);
  assert.equal(previewTotals.total,opening+movements);
  assert.equal(previewTotals.total,3753600n);
  assert.equal(previewWallets.find(w=>w.name==="Cash")?.balance,235500n);
});
test("sample funds exclude the savings wallet and subtract reservations once",()=>{
  assert.equal(previewTotals.eligible,2553600n);
  assert.equal(previewTotals.reservations,previewBills.reduce((s,b)=>s+b.amount,0n)+previewGoals.reduce((s,g)=>s+g.allocated,0n));
  assert.equal(previewTotals.available,1703600n);
  assert.equal(divideCentavos(previewTotals.available,14),121685n);
  assert.ok(previewTotals.reservations<=previewTotals.eligible);
});
test("sample category spending agrees with transactions",()=>{
  assert.equal(previewBudgets.find(b=>b.name==="Food & Drinks")?.spent,58400n);
  assert.equal(previewBudgets.find(b=>b.name==="Groceries")?.spent,89000n);
});
