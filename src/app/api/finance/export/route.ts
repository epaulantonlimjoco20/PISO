import { enforceRateLimit } from "@/lib/security/rate-limit";
import { financeIdentity } from "@/features/finance/service";
import { historyFilters } from "@/features/finance/filters";
import { historyWhere, historyOrder, entryView } from "@/features/finance/read";
import { transactionCsv } from "@/features/finance/csv";
import { FinanceError, localToday } from "@/features/finance/domain";
import { getDb } from "@/lib/db";
import { failure, RequestError } from "@/lib/http";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const profile = await financeIdentity();
    await enforceRateLimit("account:export",profile.id,3,900);
    const filters = historyFilters(Object.fromEntries(new URL(request.url).searchParams));
    const rows = await getDb().$transaction(async tx => {
      const rows = await tx.financialTransaction.findMany({ where: historyWhere(profile.id, filters), include: { wallet: true, destinationWallet: true, category: true }, orderBy: historyOrder(filters.sort), take: 5001 });
      if (rows.length > 5000) throw new FinanceError("Exports support up to 5,000 matching records. Narrow the date range or filters and try again.", 413);
      return rows.map(entryView);
    }, { isolationLevel: "RepeatableRead" });
    return new Response(transactionCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="piso-transactions-${localToday()}.csv"`, "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return error instanceof FinanceError ? failure(new RequestError(error.message, error.status)) : failure(error); }
}
