import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { pisoDb?: PrismaClient };

/** Server-only lazy client. No database connections while rendering public pages. */
export function getDb() {
  if (globalForDb.pisoDb) return globalForDb.pisoDb;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Database is not configured. Set DATABASE_URL on the server.");
  const configuredMax=Number(process.env.PISO_DB_POOL_MAX||3);
  if(!Number.isInteger(configuredMax)||configuredMax<1||configuredMax>20)throw new Error("PISO_DB_POOL_MAX must be between 1 and 20.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString,max:configuredMax,connectionTimeoutMillis:5000,idleTimeoutMillis:10000 }) });
  // Reuse the pool in production too; never cache request identities or private query results.
  globalForDb.pisoDb = db;
  return db;
}
