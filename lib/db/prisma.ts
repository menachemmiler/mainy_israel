import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaUrl?: string };

function datasourceUrl() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url || process.env.NODE_ENV === "production") return url;
  const pooled = url.includes("-pooler.") || url.includes("pgbouncer=true");
  // Neon pooler: one slot stalled every screen. Local dev is one process, so a few slots are safe.
  const limit = pooled ? 5 : 10;
  let next = url.replace(/connection_limit=\d+/, `connection_limit=${limit}`);
  if (!next.includes("connection_limit=")) {
    next += `${next.includes("?") ? "&" : "?"}connection_limit=${limit}`;
  }
  if (!next.includes("pool_timeout=")) {
    next += "&pool_timeout=30";
  }
  if (!next.includes("connect_timeout=")) {
    next += "&connect_timeout=15";
  }
  return next;
}

function createClient(url: string) {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    datasources: { db: { url } },
  });
}

const url = datasourceUrl();
export const prisma =
  globalForPrisma.prisma && globalForPrisma.prismaUrl === url
    ? globalForPrisma.prisma
    : createClient(url);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaUrl = url;
}

export default prisma;
