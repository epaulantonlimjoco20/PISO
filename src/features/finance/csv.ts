import { formatCentavos } from "../../lib/money/index.ts";
export function csvCell(value: string, trustedNumber = false) {
  // Neutralize spreadsheet formula prefixes, including leading whitespace/control characters.
  const safe = !trustedNumber && /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
type CsvEntry = { occurredAt: string; type: string; categoryName: string | null; walletName: string; destinationWalletName: string | null; amountCentavos: string; merchant: string; note: string };
export function transactionCsv(rows: CsvEntry[]) {
  const header = ["Date", "Type", "Category", "Wallet", "Destination wallet", "Amount (PHP)", "Merchant or source", "Notes"];
  return "\uFEFF" + [header.map(value => csvCell(value)).join(","), ...rows.map(row => [csvCell(row.occurredAt), csvCell(row.type), csvCell(row.categoryName ?? ""), csvCell(row.walletName), csvCell(row.destinationWalletName ?? ""), csvCell(formatCentavos(row.type === "EXPENSE" ? -BigInt(row.amountCentavos) : BigInt(row.amountCentavos)), true), csvCell(row.merchant), csvCell(row.note)].join(","))].join("\r\n") + "\r\n";
}
