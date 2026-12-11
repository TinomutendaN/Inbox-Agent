import { db } from "./db";

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function usageKey(...parts: string[]) {
  return [parts[0], today(), ...parts.slice(1)].join(":");
}

export async function getUsage(key: string) {
  const row = await db.usageCounter.findUnique({ where: { key } });
  return row?.count ?? 0;
}

/**
 * Counts one use against a daily limit. Returns false (and does not count)
 * when the limit is already reached.
 */
export async function consume(key: string, limit: number) {
  const current = await getUsage(key);
  if (current >= limit) return false;
  await db.usageCounter.upsert({
    where: { key },
    create: { key, count: 1 },
    update: { count: { increment: 1 } },
  });
  return true;
}
