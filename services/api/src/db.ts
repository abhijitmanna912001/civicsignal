// Lazily created Prisma client (Prisma 7 + the official pg driver adapter).
// Server-side only: DATABASE_URL is read from the process environment and is never logged,
// returned or placed in an error message.
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client.ts";

type Client = InstanceType<typeof PrismaClient>;

// Reuse one client per process (also across dev hot reloads).
const globalForPrisma = globalThis as unknown as { civicSignalPrisma?: Client };

export class DatabaseConfigError extends Error {
  constructor() {
    super("DATABASE_URL is not set for this server process");
    this.name = "DatabaseConfigError";
  }
}

export function getPrisma(): Client {
  if (globalForPrisma.civicSignalPrisma) return globalForPrisma.civicSignalPrisma;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new DatabaseConfigError();
  const adapter = new PrismaPg({
    connectionString,
    // Fail fast when Postgres is down instead of hanging the request.
    connectionTimeoutMillis: 5_000,
    max: 5,
  });
  const client = new PrismaClient({ adapter });
  globalForPrisma.civicSignalPrisma = client;
  return client;
}
