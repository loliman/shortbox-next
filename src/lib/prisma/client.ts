import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { env } from "../env";

declare global {
  var __shortboxPrisma__: PrismaClient | undefined;
  var __shortboxPrismaPool__: Pool | undefined;
}

const prismaPool =
  globalThis.__shortboxPrismaPool__ ??
  new Pool({
    connectionString: env.DATABASE_URL,
    allowExitOnIdle: env.NODE_ENV !== "production",
  });

const prismaAdapter = new PrismaPg(prismaPool);

export const prisma =
  globalThis.__shortboxPrisma__ ??
  new PrismaClient({
    adapter: prismaAdapter,
    log: [
      { emit: "event", level: "warn" },
      { emit: "event", level: "error" },
    ],
  });

type PrismaLogListenerClient = {
  $on(eventType: "warn" | "error", callback: (event: { message: string }) => void): void;
};

const loggablePrisma = prisma as unknown as PrismaLogListenerClient;

loggablePrisma.$on("warn", (e) => {
  process.stderr.write(`Prisma Warn: ${e.message}\n`);
});

loggablePrisma.$on("error", (e) => {
  process.stderr.write(`Prisma Error: ${e.message}\n`);
});

if (env.NODE_ENV !== "production") {
  globalThis.__shortboxPrisma__ = prisma;
  globalThis.__shortboxPrismaPool__ = prismaPool;
}
