/** Synthetic public examples only. Never import this into authenticated services. */
export const previewTransactions = [
  { id: "sample-1", name: "Lunch at the canteen", category: "Food & Drinks", wallet: "Cash", date: "2026-06-15", type: "expense", amount: 18500n, note: "Lunch" },
  { id: "sample-2", name: "Ride to campus", category: "Transportation", wallet: "Cash", date: "2026-06-15", type: "expense", amount: 6500n, note: "Morning commute" },
  { id: "sample-3", name: "Weekly groceries", category: "Groceries", wallet: "BPI", date: "2026-06-14", type: "expense", amount: 89000n, note: "Market essentials" },
  { id: "sample-4", name: "Coffee with friends", category: "Food & Drinks", wallet: "GCash", date: "2026-06-13", type: "expense", amount: 15900n, note: "Weekend coffee" },
  { id: "sample-5", name: "Monthly allowance", category: "Allowance", wallet: "BPI", date: "2026-06-12", type: "income", amount: 1500000n, note: "June allowance" },
  { id: "sample-6", name: "School supplies", category: "School", wallet: "BPI", date: "2026-06-12", type: "expense", amount: 32000n, note: "Notebooks and pens" },
  { id: "sample-7", name: "Lunch with classmates", category: "Food & Drinks", wallet: "Cash", date: "2026-06-11", type: "expense", amount: 24000n, note: "After class" },
  { id: "sample-8", name: "Music subscription", category: "Entertainment", wallet: "GCash", date: "2026-06-10", type: "expense", amount: 12900n, note: "Monthly subscription" },
] as const;

const walletDefinitions = [
  { name: "Cash", type: "Cash", opening: 284500n, spendable: true },
  { name: "GCash", type: "E-wallet", opening: 496900n, spendable: true },
  { name: "BPI", type: "Bank", opening: 471000n, spendable: true },
  { name: "Emergency savings", type: "Savings", opening: 1200000n, spendable: false },
] as const;

export const previewWallets = walletDefinitions.map((wallet) => ({
  ...wallet,
  balance: previewTransactions
    .filter((transaction) => transaction.wallet === wallet.name)
    .reduce<bigint>((balance, transaction) => balance + (transaction.type === "income" ? transaction.amount : -transaction.amount), wallet.opening),
}));

export const previewBills = [
  { name: "Room rent", date: "Jun 20", amount: 550000n },
  { name: "Internet", date: "Jun 22", amount: 100000n },
];
export const previewGoals = [
  { name: "A laptop for what’s next", target: 4500000n, allocated: 200000n, label: "New laptop" },
];

const total = previewWallets.reduce((sum, wallet) => sum + wallet.balance, 0n);
const eligible = previewWallets
  .filter((wallet) => wallet.spendable)
  .reduce((sum, wallet) => sum + wallet.balance, 0n);
const reservations = previewBills.reduce((sum, bill) => sum + bill.amount, 0n)
  + previewGoals.reduce((sum, goal) => sum + goal.allocated, 0n);

export const previewTotals = { total, eligible, reservations, available: eligible - reservations };

export const previewBudgets = [
  { name: "Food & Drinks", limit: 150000n, tone: "green" as const },
  { name: "Transportation", limit: 80000n, tone: "lime" as const },
  { name: "Groceries", limit: 120000n, tone: "coral" as const },
].map((budget) => ({
  ...budget,
  spent: previewTransactions
    .filter((transaction) => transaction.type === "expense" && transaction.category === budget.name)
    .reduce((sum, transaction) => sum + transaction.amount, 0n),
}));
