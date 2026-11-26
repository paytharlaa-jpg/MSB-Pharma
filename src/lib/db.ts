import { PrismaClient } from "@prisma/client";
import path from "path";
import fs from "fs";

function resolveDatabaseUrl(): string | undefined {
  const envUrl = process.env.DATABASE_URL;
  // If user provided a remote database connection (e.g. Postgres, MySQL)
  if (envUrl && !envUrl.startsWith("file:")) {
    return envUrl;
  }

  try {
    const rootDb = path.resolve(process.cwd(), "dev.db");
    const prismaDb = path.resolve(process.cwd(), "prisma", "dev.db");

    const rootTime = fs.existsSync(rootDb) ? fs.statSync(rootDb).mtimeMs : 0;
    const prismaTime = fs.existsSync(prismaDb) ? fs.statSync(prismaDb).mtimeMs : 0;

    // If one file is newer, synchronize to keep both in sync
    if (prismaTime > rootTime && prismaTime > 0) {
      fs.copyFileSync(prismaDb, rootDb);
    } else if (rootTime > prismaTime && rootTime > 0) {
      fs.copyFileSync(rootDb, prismaDb);
    }

    const chosenDb = prismaTime >= rootTime ? prismaDb : rootDb;

    const normalized = chosenDb.replace(/\\/g, "/");
    return `file:${normalized}`;
  } catch (err) {
    console.warn("Database path resolution fallback:", err);
    return envUrl;
  }
}

const dbUrl = resolveDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: dbUrl
      ? {
          db: {
            url: dbUrl,
          },
        }
      : undefined,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
