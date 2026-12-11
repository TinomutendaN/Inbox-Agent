import type { Email } from "@prisma/client";
import { db } from "./db";
import { SAMPLE_EMAILS } from "./samples";

export async function seedSamples() {
  await db.email.deleteMany({ where: { source: "SAMPLE" } });
  const now = Date.now();
  for (const s of SAMPLE_EMAILS) {
    await db.email.create({
      data: {
        source: "SAMPLE",
        fromName: s.fromName,
        fromEmail: s.fromEmail,
        subject: s.subject,
        body: s.body,
        receivedAt: new Date(now - s.minutesAgo * 60_000),
      },
    });
  }
}

export async function ensureSamples() {
  const count = await db.email.count({ where: { source: "SAMPLE" } });
  if (count === 0) await seedSamples();
}

/** Shape sent to the browser for the inbox list. */
export function toListItem(e: Email) {
  return {
    id: e.id,
    source: e.source,
    fromName: e.fromName,
    fromEmail: e.fromEmail,
    subject: e.subject,
    preview: e.body.replace(/\s+/g, " ").slice(0, 120),
    receivedAt: e.receivedAt.toISOString(),
    status: e.status,
    category: e.category,
    priority: e.priority,
  };
}
