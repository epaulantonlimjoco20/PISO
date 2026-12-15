import { Prisma } from "@/generated/prisma/client";

/** Shared production SQL, also executed against ephemeral PostgreSQL in migration tests. */
export function balanceSql(owner: string, walletId: string) {
  return Prisma.sql`
    SELECT (w."openingBalanceCentavos" + COALESCE((
      SELECT SUM(CASE WHEN f."walletId" = w.id THEN CASE WHEN f.type IN ('EXPENSE','TRANSFER') THEN -f."amountCentavos" ELSE f."amountCentavos" END ELSE f."amountCentavos" END)
      FROM financial_transactions f WHERE f."userId" = ${owner}::uuid AND f."deletedAt" IS NULL AND (f."walletId" = w.id OR f."destinationWalletId" = w.id)
    ),0))::bigint AS balance FROM wallets w WHERE w.id = ${walletId}::uuid AND w."userId" = ${owner}::uuid
  `;
}
export function walletBalancesSql(owner: string) {
  return Prisma.sql`
    WITH legs AS (
      SELECT "walletId" AS id, CASE WHEN type IN ('EXPENSE','TRANSFER') THEN -"amountCentavos" ELSE "amountCentavos" END AS delta
      FROM financial_transactions WHERE "userId" = ${owner}::uuid AND "deletedAt" IS NULL
      UNION ALL
      SELECT "destinationWalletId", "amountCentavos" FROM financial_transactions WHERE "userId" = ${owner}::uuid AND "deletedAt" IS NULL AND type = 'TRANSFER'
    ) SELECT w.id, (w."openingBalanceCentavos" + COALESCE(SUM(l.delta),0))::bigint AS balance FROM wallets w LEFT JOIN legs l ON l.id = w.id WHERE w."userId" = ${owner}::uuid GROUP BY w.id
  `;
}
/** Reservations protect current funds only; they never rewrite historical ledger balances. */
export function reservationCoverageSql(owner: string, walletIds: string[]) {
  return Prisma.sql`
    WITH balances AS (${walletBalancesSql(owner)}), held AS (
      SELECT "walletId" AS id, SUM("fundedCentavos") AS amount FROM reservations
      WHERE "userId" = ${owner}::uuid AND "releasedAt" IS NULL GROUP BY "walletId"
    ) SELECT b.id FROM balances b JOIN held h ON h.id = b.id
    WHERE b.id IN (${Prisma.join(walletIds.map(id => Prisma.sql`${id}::uuid`))}) AND h.amount > 0 AND h.amount > b.balance
  `;
}
export function solvencySql(owner: string, walletIds: string[]) {
  const ids = Prisma.join(walletIds.map(value => Prisma.sql`${value}::uuid`));
  return Prisma.sql`
    WITH legs AS (
      SELECT f."walletId" AS id, f."occurredAt" AS day, CASE WHEN f.type IN ('EXPENSE','TRANSFER') THEN -f."amountCentavos" ELSE f."amountCentavos" END AS delta
      FROM financial_transactions f WHERE f."userId" = ${owner}::uuid AND f."deletedAt" IS NULL AND f."walletId" IN (${ids})
      UNION ALL
      SELECT f."destinationWalletId", f."occurredAt", f."amountCentavos" FROM financial_transactions f
      WHERE f."userId" = ${owner}::uuid AND f."deletedAt" IS NULL AND f.type = 'TRANSFER' AND f."destinationWalletId" IN (${ids})
    ), days AS (SELECT id, day, SUM(delta) AS delta FROM legs GROUP BY id, day),
    running AS (SELECT id, SUM(delta) OVER (PARTITION BY id ORDER BY day ROWS UNBOUNDED PRECEDING) AS movement FROM days)
    SELECT w.id FROM wallets w LEFT JOIN running r ON r.id = w.id
    WHERE w."userId" = ${owner}::uuid AND w.id IN (${ids})
    GROUP BY w.id, w."openingBalanceCentavos"
    HAVING MIN(w."openingBalanceCentavos" + COALESCE(r.movement,0)) < 0
      OR MAX(w."openingBalanceCentavos" + COALESCE(r.movement,0)) > 9223372036854775807
  `;
}
