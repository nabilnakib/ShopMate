import "dotenv/config";
import { prisma } from "../prisma.js";

const endpoint = process.env.NOTIFICATION_WEBHOOK_URL;
const token = process.env.NOTIFICATION_WEBHOOK_TOKEN;
const intervalMs = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 3000);

async function deliverOne() {
  if (!endpoint) return false;
  const event = await prisma.outboxEvent.findFirst({
    where: {
      availableAt: { lte: new Date() },
      OR: [{ status: "PENDING" }, { status: "PROCESSING" }],
    },
    orderBy: { createdAt: "asc" },
  });
  if (!event) return false;

  const claimed = await prisma.outboxEvent.updateMany({
    where: { id: event.id, status: event.status, availableAt: { lte: new Date() } },
    data: { status: "PROCESSING", attempts: { increment: 1 }, availableAt: new Date(Date.now() + 60000) },
  });
  if (!claimed.count) return true;

  try {
    if (!endpoint) throw new Error("NOTIFICATION_WEBHOOK_URL is not configured");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-ShopMate-Event": event.eventType,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ id: event.id, type: event.eventType, aggregateId: event.aggregateId, payload: event.payload }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Notification webhook returned HTTP ${response.status}`);
    await prisma.outboxEvent.update({ where: { id: event.id }, data: { status: "PROCESSED", processedAt: new Date(), lastError: null } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown delivery error";
    const attempts = event.attempts + 1;
    await prisma.outboxEvent.update({
      where: { id: event.id },
      data: {
        status: attempts >= 8 ? "FAILED" : "PENDING",
        availableAt: new Date(Date.now() + Math.min(3600000, 1000 * 2 ** Math.min(attempts, 11))),
        lastError: message.slice(0, 1000),
      },
    });
  }
  return true;
}

async function main() {
  console.log("ShopMate outbox worker started.");
  let stopping = false;
  process.on("SIGINT", () => { stopping = true; });
  process.on("SIGTERM", () => { stopping = true; });
  while (!stopping) {
    try {
      const found = await deliverOne();
      if (!found) await new Promise(resolve => setTimeout(resolve, intervalMs));
    } catch (error) {
      console.error("Outbox poll failed:", error);
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  }
  await prisma.$disconnect();
}
void main();
