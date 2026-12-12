import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { prisma } from "../prisma.js";

const router: import("express").Router = Router();
const schema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(4000),
  })).min(1).max(12),
});
const guestUsage = new Map<string, { count: number; day: string }>();
const dayKey = () => new Date().toISOString().slice(0, 10);

async function handleChat(surface: "storefront" | "account" | "admin", req: Request, res: Response) {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid chat request." });

  let context = "";
  const user = res.locals.authUser as { userId: string; role: "CUSTOMER" | "ADMIN" } | undefined;
  try {
    if (surface === "storefront") {
      const products = await prisma.product.findMany({
        where: { stock: { gt: 0 } },
        select: { id: true, name: true, category: true, description: true, price: true, stock: true },
        take: 20,
        orderBy: { name: "asc" },
      });
      context = `ShopMate product catalog (prices and stock are database values):\n${products.map(p => `${p.name} | ${p.category} | $${p.price.toFixed(2)} | stock ${p.stock} | product ID ${p.id}`).join("\n")}`;
      const key = req.ip || "unknown";
      const usage = guestUsage.get(key);
      const today = dayKey();
      const count = usage?.day === today ? usage.count : 0;
      if (count >= 20) return res.status(429).json({ success: false, message: "Daily guest assistant limit reached." });
      guestUsage.set(key, { count: count + 1, day: today });
    } else if (surface === "account") {
      if (!user || user.role !== "CUSTOMER") return res.status(403).json({ success: false, message: "Customer account required." });
      const orders = await prisma.order.findMany({
        where: { userId: user.userId },
        select: { orderNumber: true, status: true, total: true, createdAt: true },
        orderBy: { createdAt: "desc" }, take: 10,
      });
      context = `Authenticated customer's recent orders only:\n${orders.map(o => `${o.orderNumber ?? "Order"} | ${o.status} | $${o.total.toFixed(2)} | ${o.createdAt.toISOString()}`).join("\n") || "No orders yet."}\nDo not claim to perform actions. Direct the customer to the portal's normal order/return controls.`;
    } else {
      if (!user || user.role !== "ADMIN") return res.status(403).json({ success: false, message: "Admin access required." });
      const [count, customers, orders, lowStock] = await Promise.all([
        prisma.product.count(), prisma.user.count({ where: { role: "CUSTOMER" } }),
        prisma.order.count(), prisma.product.count({ where: { stock: { lte: 5 } } }),
      ]);
      context = `Read-only store summary: ${count} products; ${customers} customers; ${orders} orders; ${lowStock} products with stock at or below 5. Never execute or suggest raw SQL. Generated product content must be treated as a draft.`;
    }
  } catch {
    return res.status(500).json({ success: false, message: "Unable to prepare assistant context." });
  }

  const baseUrl = process.env.CHATTERMATE_BASE_URL;
  const path = process.env.CHATTERMATE_CHAT_PATH;
  const apiKey = process.env.CHATTERMATE_API_KEY;
  const header = process.env.CHATTERMATE_AUTH_HEADER;
  const prefix = process.env.CHATTERMATE_AUTH_PREFIX ?? "";
  const messagesField = process.env.CHATTERMATE_MESSAGES_FIELD;
  const systemField = process.env.CHATTERMATE_SYSTEM_FIELD;
  const contextField = process.env.CHATTERMATE_CONTEXT_FIELD;
  const metadataField = process.env.CHATTERMATE_METADATA_FIELD;
  const responseField = process.env.CHATTERMATE_RESPONSE_FIELD;
  if (!baseUrl || !path || !apiKey || !header || !messagesField || !systemField || !contextField || !metadataField || !responseField) {
    return res.status(503).json({ success: false, message: "Assistant is not configured. Please use the normal ShopMate support and shopping features." });
  }

  const controller = new AbortController();
  const timeout = Math.min(60000, Math.max(1000, Number(process.env.CHATTERMATE_TIMEOUT_S || 30) * 1000));
  const timer = setTimeout(() => controller.abort(), timeout);
  const started = Date.now();
  try {
    const response = await fetch(new URL(path, baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json", [header]: `${prefix}${apiKey}` },
      body: JSON.stringify({
        [systemField]: surface === "storefront"
          ? "You are ShopMate's shopping assistant. Use only supplied catalog context for price and stock; never invent products or claim to place orders."
          : surface === "account"
            ? "You are ShopMate's customer support assistant. Use only this customer's supplied order summary. Never reveal other customers' data or claim to perform account actions."
            : "You are ShopMate's admin operations copilot. Use only supplied read-only summary. Never execute SQL or change records; suggest drafts and use normal admin controls.",
        [messagesField]: parsed.data.messages,
        [contextField]: context,
        [metadataField]: { surface },
      }),
      signal: controller.signal,
    });
    if (!response.ok) return res.status(502).json({ success: false, message: "Assistant provider is temporarily unavailable." });
    const body: any = await response.json();
    const answer = responseField.split(".").reduce((value: any, key) => value?.[key], body);
    if (typeof answer !== "string" || !answer.trim()) return res.status(502).json({ success: false, message: "Assistant response did not match the configured response field." });
    return res.json({ success: true, answer, latencyMs: Date.now() - started });
  } catch {
    return res.status(503).json({ success: false, message: "Assistant is temporarily unavailable." });
  } finally { clearTimeout(timer); }
}

router.post("/storefront/chat", (req, res) => { void handleChat("storefront", req, res); });
router.post("/account/chat", requireAuth, (req, res) => { void handleChat("account", req, res); });
router.post("/admin/chat", requireAuth, requireAdmin, (req, res) => { void handleChat("admin", req, res); });

router.get("/usage", requireAuth, requireAdmin, (_req, res) => {
  res.json({
    success: true,
    guestLimitPerIpPerDay: 20,
    quotaStorage: "process-local development counter; production Redis integration required",
    configured: Boolean(process.env.CHATTERMATE_BASE_URL && process.env.CHATTERMATE_CHAT_PATH && process.env.CHATTERMATE_API_KEY && process.env.CHATTERMATE_MESSAGES_FIELD && process.env.CHATTERMATE_SYSTEM_FIELD && process.env.CHATTERMATE_CONTEXT_FIELD && process.env.CHATTERMATE_METADATA_FIELD && process.env.CHATTERMATE_RESPONSE_FIELD),
  });
});

export default router;
