import "dotenv/config";
import { defineConfig } from "prisma/config";

// No fallback credentials. Schema validation/generation can run without a database.
const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: databaseUrl ? { url: databaseUrl } : undefined,
});
