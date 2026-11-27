import { PrismaClient } from "@prisma/client";

// PostgreSQL (Neon). The connection link comes from DATABASE_URL:
// the .env file on this computer, and Project Settings → Environment Variables on Vercel.
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:")) {
  console.error("DATABASE_URL must be the Neon PostgreSQL connection link (see docs/database-setup.md).");
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
