import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

const router: import("express").Router = Router();
const routeParam = (req: Request, key: string): string => { const value = req.params[key]; return Array.isArray(value) ? (value[0] ?? "") : (value ?? ""); };
type Actor = { userId: string; role: "CUSTOMER" | "ADMIN" };
const actor = (res: Response) => res.locals.authUser as Actor | undefined;
const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, message });

// ---------- Admin dashboard ----------
router.get("/admin/dashboard", requireAuth, requirePermission("reports:read"), async (_req, res) => {
  try {
    const [products, customers, orders, returns, tickets, revenue] = await Promise.all([
      prisma.product.count(),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.order.count(),
      prisma.returnRequest.count({ where: { status: { in: ["REQUESTED", "APPROVED", "RECEIVED", "INSPECTED"] } } }),
      prisma.supportTicket.count({ where: { status: "OPEN" } }),
      prisma.order.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { total: true } }),
    ]);
    res.json({ success: true, metrics: { products, customers, orders, openReturns: returns, openTickets: tickets, grossOrderValue: revenue._sum.total ?? 0 } });
  } catch { fail(res, 500, "Unable to load dashboard metrics."); }
});


// ---------- Reporting summary ----------
router.get("/admin/reports/summary", requireAuth, requirePermission("reports:read"), async (_req, res) => {
  try {
    const [orders, cancelled, delivered, returns, products, stock] = await Promise.all([
      prisma.order.aggregate({ _sum: { total: true }, _count: { id: true } }),
      prisma.order.count({ where: { status: "CANCELLED" } }),
      prisma.order.count({ where: { status: "DELIVERED" } }),
      prisma.returnRequest.count(),
      prisma.product.count(),
      prisma.product.aggregate({ _sum: { stock: true } }),
    ]);
    res.json({ success: true, report: {
      orderCount: orders._count.id, grossOrderValue: orders._sum.total ?? 0,
      cancelledOrders: cancelled, deliveredOrders: delivered,
      returnRequests: returns, productCount: products, unitsInStock: stock._sum.stock ?? 0,
    }});
  } catch { fail(res, 500, "Unable to generate report."); }
});

// ---------- Inventory ledger ----------
router.get("/admin/inventory", requireAuth, requirePermission("inventory:read"), async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: req.query.lowStock === "true" ? { stock: { lte: 5 } } : {},
      select: { id: true, name: true, category: true, stock: true, price: true },
      orderBy: { stock: "asc" },
    });
    res.json({ success: true, products });
  } catch { fail(res, 500, "Unable to load inventory."); }
});

router.post("/admin/inventory/:productId/adjust", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ change: z.number().int().min(-100000).max(100000).refine(v => v !== 0), reason: z.string().trim().min(3).max(250) }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Provide a non-zero integer change and a reason.");
  try {
    const result = await prisma.$transaction(async tx => {
      const product = await tx.product.findUnique({ where: { id: routeParam(req, "productId") } });
      if (!product) throw new Error("NOT_FOUND");
      const after = product.stock + parsed.data.change;
      if (after < 0) throw new Error("INSUFFICIENT");
      const updated = await tx.product.update({ where: { id: product.id }, data: { stock: after } });
      await tx.inventoryMovement.create({ data: {
        productId: product.id, actorId: actor(res)?.userId, type: parsed.data.change > 0 ? "RESTOCK" : "ADJUSTMENT",
        quantity: parsed.data.change, beforeStock: product.stock, afterStock: after, reason: parsed.data.reason,
      }});
      return updated;
    });
    res.json({ success: true, product: result });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return fail(res, 404, "Product not found.");
    if (e instanceof Error && e.message === "INSUFFICIENT") return fail(res, 409, "Stock cannot become negative.");
    fail(res, 500, "Unable to adjust inventory.");
  }
});

router.get("/admin/inventory/movements", requireAuth, requirePermission("inventory:read"), async (_req, res) => {
  try {
    const movements = await prisma.inventoryMovement.findMany({ include: { product: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
    res.json({ success: true, movements });
  } catch { fail(res, 500, "Unable to load inventory movements."); }
});

// ---------- Shipment lifecycle ----------
const shipmentStatus = z.enum(["LABEL_CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "EXCEPTION", "RETURNED_TO_SENDER"]);
router.post("/admin/shipments", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = z.object({
    orderId: z.string().uuid(),
    carrier: z.string().trim().min(2).max(50),
    items: z.array(z.object({ orderItemId: z.string().uuid(), quantity: z.number().int().positive() })).min(1).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "A valid order ID, carrier and optional shipment item quantities are required.");
  try {
    const shipment = await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: parsed.data.orderId }, include: { items: true, shipments: { include: { items: true } } } });
      if (!order) throw new Error("NOT_FOUND");
      if (!["PROCESSING", "SHIPPED"].includes(order.status)) throw new Error("INVALID_ORDER_STATUS");
      const alreadyShipped = new Map<string, number>();
      for (const sh of order.shipments) for (const item of sh.items) alreadyShipped.set(item.orderItemId, (alreadyShipped.get(item.orderItemId) ?? 0) + item.quantity);
      const requested = parsed.data.items ?? order.items.map(item => ({ orderItemId: item.id, quantity: item.quantity - (alreadyShipped.get(item.id) ?? 0) })).filter(item => item.quantity > 0);
      if (!requested.length) throw new Error("FULLY_SHIPPED");
      const seen = new Set<string>();
      for (const item of requested) {
        const orderItem = order.items.find(x => x.id === item.orderItemId);
        if (!orderItem || seen.has(item.orderItemId) || item.quantity + (alreadyShipped.get(item.orderItemId) ?? 0) > orderItem.quantity) throw new Error("INVALID_ITEMS");
        seen.add(item.orderItemId);
      }
      const trackingNumber = `SM${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      return tx.shipment.create({ data: {
        orderId: order.id, carrier: parsed.data.carrier, trackingNumber,
        events: { create: { status: "LABEL_CREATED", description: "Shipping label created." } },
        items: { create: requested.map(item => ({ orderItemId: item.orderItemId, quantity: item.quantity })) },
      }, include: { events: true, items: { include: { orderItem: { include: { product: true } } } } } });
    }, { isolationLevel: "Serializable" });
    res.status(201).json({ success: true, shipment });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return fail(res, 404, "Order not found.");
    if (e instanceof Error && e.message === "INVALID_ORDER_STATUS") return fail(res, 409, "Only processing or partially shipped orders can be shipped.");
    if (e instanceof Error && e.message === "FULLY_SHIPPED") return fail(res, 409, "All order items have already been assigned to shipments.");
    if (e instanceof Error && e.message === "INVALID_ITEMS") return fail(res, 409, "Shipment quantities exceed the unshipped order quantities.");
    fail(res, 409, "Unable to create shipment due to a concurrent order update.");
  }
});

router.patch("/admin/shipments/:id/status", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = z.object({ status: shipmentStatus, description: z.string().trim().min(3).max(250), location: z.string().max(120).optional() }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Invalid shipment update.");
  try {
    const shipment = await prisma.$transaction(async tx => {
      const current = await tx.shipment.findUnique({ where: { id: routeParam(req, "id") }, include: { order: true } });
      if (!current) throw new Error("NOT_FOUND");
      const allowed: Record<string, string[]> = {
        LABEL_CREATED: ["PICKED_UP", "EXCEPTION"], PICKED_UP: ["IN_TRANSIT", "EXCEPTION"],
        IN_TRANSIT: ["OUT_FOR_DELIVERY", "EXCEPTION", "RETURNED_TO_SENDER"],
        OUT_FOR_DELIVERY: ["DELIVERED", "EXCEPTION"], EXCEPTION: ["IN_TRANSIT", "RETURNED_TO_SENDER"],
        DELIVERED: [], RETURNED_TO_SENDER: [],
      };
      if (!allowed[current.status].includes(parsed.data.status)) throw new Error("INVALID_TRANSITION");
      const updated = await tx.shipment.update({ where: { id: current.id }, data: {
        status: parsed.data.status, ...(parsed.data.status === "PICKED_UP" ? { shippedAt: new Date() } : {}),
        ...(parsed.data.status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
      }});
      await tx.trackingEvent.create({ data: { shipmentId: current.id, status: parsed.data.status, description: parsed.data.description, location: parsed.data.location } });
      await tx.outboxEvent.create({
        data: {
          eventType: "shipment.status_changed",
          aggregateId: current.id,
          payload: {
            orderId: current.orderId,
            trackingNumber: current.trackingNumber,
            carrier: current.carrier,
            status: parsed.data.status,
            description: parsed.data.description,
          },
        },
      });
      const allShipments = await tx.shipment.findMany({ where: { orderId: current.orderId }, include: { items: true } });
      const orderItems = await tx.orderItem.findMany({ where: { orderId: current.orderId } });
      const shippedByLine = new Map<string, number>();
      for (const sh of allShipments) for (const line of sh.items) shippedByLine.set(line.orderItemId, (shippedByLine.get(line.orderItemId) ?? 0) + line.quantity);
      const allItemsAllocated = orderItems.every(line => (shippedByLine.get(line.id) ?? 0) >= line.quantity);
      const allShipmentsDelivered = allShipments.length > 0 && allShipments.every(sh => sh.status === "DELIVERED");
      const nextOrderStatus = allShipmentsDelivered ? "DELIVERED" : allItemsAllocated ? "SHIPPED" : "PROCESSING";
      const previous = current.order.status;
      if (nextOrderStatus !== previous) {
        await tx.order.update({ where: { id: current.orderId }, data: { status: nextOrderStatus, ...(nextOrderStatus === "DELIVERED" ? { deliveredAt: new Date() } : {}) } });
        await tx.orderStatusHistory.create({ data: { orderId: current.orderId, fromStatus: previous, toStatus: nextOrderStatus, reason: nextOrderStatus === "DELIVERED" ? "All shipment items delivered" : nextOrderStatus === "SHIPPED" ? "All order items allocated to shipments" : "Partial shipment created" } });
      }
      return updated;
    });
    res.json({ success: true, shipment });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return fail(res, 404, "Shipment not found.");
    if (e instanceof Error && e.message === "INVALID_TRANSITION") return fail(res, 409, "That shipment status transition is not allowed.");
    fail(res, 500, "Unable to update shipment.");
  }
});

router.get("/orders/:id/tracking", requireAuth, async (req, res) => {
  const user = actor(res);
  try {
    const order = await prisma.order.findUnique({ where: { id: routeParam(req, "id") }, select: { userId: true, shipments: { include: { events: { orderBy: { createdAt: "asc" } }, items: { include: { orderItem: { include: { product: true } } } } } } } });
    if (!order) return fail(res, 404, "Order not found.");
    if (!user || (order.userId !== user.userId && user.role !== "ADMIN")) return fail(res, 403, "You cannot view this tracking information.");
    res.json({ success: true, shipments: order.shipments });
  } catch { fail(res, 500, "Unable to load tracking information."); }
});

// ---------- Returns / RMA ----------
router.post("/returns", requireAuth, async (req, res) => {
  const parsed = z.object({
    orderId: z.string().uuid(),
    reason: z.string().trim().min(3).max(120),
    details: z.string().max(1000).optional(),
    items: z.array(z.object({ orderItemId: z.string().uuid(), quantity: z.number().int().positive() })).min(1).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Provide a valid order, return reason and item quantities.");
  const user = actor(res);
  if (!user) return fail(res, 401, "Authentication required.");
  try {
    const ret = await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: parsed.data.orderId }, include: { items: true } });
      if (!order || order.userId !== user.userId) throw new Error("NOT_FOUND");
      if (order.status !== "DELIVERED") throw new Error("NOT_DELIVERED");
      const deliveredAt = order.deliveredAt ?? order.updatedAt;
      if ((Date.now() - deliveredAt.getTime()) / 86400000 > Number(process.env.RETURN_WINDOW_DAYS || 30)) throw new Error("WINDOW_EXPIRED");
      const existing = await tx.returnRequest.findFirst({ where: { orderId: order.id, status: { notIn: ["REJECTED", "CLOSED"] } } });
      if (existing) throw new Error("RETURN_EXISTS");
      const previousReturns = await tx.returnRequest.findMany({
        where: { orderId: order.id, status: { not: "REJECTED" } },
        include: { items: true },
      });
      const previouslyRequested = new Map<string, number>();
      for (const previous of previousReturns) for (const line of previous.items) {
        previouslyRequested.set(line.orderItemId, (previouslyRequested.get(line.orderItemId) ?? 0) + line.quantity);
      }
      const requested = parsed.data.items ?? order.items.map(item => ({ orderItemId: item.id, quantity: item.quantity - (previouslyRequested.get(item.id) ?? 0) })).filter(item => item.quantity > 0);
      const seen = new Set<string>();
      for (const item of requested) {
        const line = order.items.find(x => x.id === item.orderItemId);
        if (!line || seen.has(item.orderItemId) || item.quantity + (previouslyRequested.get(item.orderItemId) ?? 0) > line.quantity) throw new Error("INVALID_RETURN_ITEMS");
        seen.add(item.orderItemId);
      }
      if (!requested.length) throw new Error("NO_RETURNABLE_ITEMS");
      return tx.returnRequest.create({ data: {
        orderId: order.id, userId: user.userId, reason: parsed.data.reason, details: parsed.data.details,
        items: { create: requested.map(item => ({ orderItemId: item.orderItemId, quantity: item.quantity })) },
      }, include: { items: { include: { orderItem: { include: { product: true } } } } } });
    }, { isolationLevel: "Serializable" });
    res.status(201).json({ success: true, returnRequest: ret });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return fail(res, 404, "Order not found.");
    if (e instanceof Error && e.message === "NOT_DELIVERED") return fail(res, 409, "Only delivered orders can be returned.");
    if (e instanceof Error && e.message === "WINDOW_EXPIRED") return fail(res, 409, "The return window has expired.");
    if (e instanceof Error && e.message === "RETURN_EXISTS") return fail(res, 409, "A return is already open for this order.");
    if (e instanceof Error && e.message === "INVALID_RETURN_ITEMS") return fail(res, 400, "Return item quantities exceed the remaining returnable quantity.");
    if (e instanceof Error && e.message === "NO_RETURNABLE_ITEMS") return fail(res, 409, "All order quantities have already been returned.");
    return fail(res, 409, "Unable to create return request.");
  }
});

router.get("/returns/mine", requireAuth, async (_req, res) => {
  const user = actor(res);
  try {
    const returns = await prisma.returnRequest.findMany({ where: user?.role === "ADMIN" ? {} : { userId: user?.userId }, include: { order: { select: { orderNumber: true, total: true, status: true } }, user: { select: { name: true, email: true } }, items: { include: { orderItem: { include: { product: { select: { name: true } } } } } } }, orderBy: { createdAt: "desc" } });
    res.json({ success: true, returns });
  } catch { fail(res, 500, "Unable to load returns."); }
});

router.patch("/admin/returns/:id", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = z.object({ action: z.enum(["approve", "reject", "receive", "inspect", "refund", "close"]), condition: z.enum(["RESELLABLE", "DAMAGED", "UNSELLABLE"]).optional() }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Invalid return action.");
  try {
    const updated = await prisma.$transaction(async tx => {
      const ret = await tx.returnRequest.findUnique({ where: { id: routeParam(req, "id") }, include: { order: true, items: { include: { orderItem: true } } } });
      if (!ret) throw new Error("NOT_FOUND");
      const next: Record<string, string> = { approve: "APPROVED", reject: "REJECTED", receive: "RECEIVED", inspect: "INSPECTED", refund: "REFUNDED", close: "CLOSED" };
      const allowed: Record<string, string[]> = { REQUESTED: ["approve", "reject"], APPROVED: ["receive"], RECEIVED: ["inspect"], INSPECTED: ["refund", "close"], REFUNDED: ["close"], REJECTED: ["close"], CLOSED: [] };
      if (!allowed[ret.status].includes(parsed.data.action)) throw new Error("INVALID_TRANSITION");
      if (parsed.data.action === "inspect" && !parsed.data.condition) throw new Error("CONDITION_REQUIRED");
      if (parsed.data.action === "refund" && !ret.inspectedCondition) throw new Error("NOT_INSPECTED");
      const data: any = { status: next[parsed.data.action] };
      if (parsed.data.action === "inspect") data.inspectedCondition = parsed.data.condition;
      if (parsed.data.action === "refund") data.refundAmount = ret.order.total;
      const saved = await tx.returnRequest.update({ where: { id: ret.id }, data });
      if (parsed.data.action === "refund") {
        // Status-only refund record; no gateway money movement occurs in v1.
        const refundAmount = ret.items.reduce((sum, line) => sum + line.orderItem.price * line.quantity, 0);
        await tx.refundRecord.create({ data: { returnRequestId: ret.id, amount: refundAmount, status: "PENDING" } });
        await tx.returnRequest.update({ where: { id: ret.id }, data: { refundAmount } });
        if (ret.inspectedCondition === "RESELLABLE") for (const line of ret.items) {
          const product = await tx.product.findUnique({ where: { id: line.orderItem.productId } });
          if (!product) continue;
          const after = product.stock + line.quantity;
          await tx.product.update({ where: { id: product.id }, data: { stock: after } });
          const primary = await tx.warehouse.findFirst({ where: { active: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
          if (primary) {
            await tx.inventoryLevel.upsert({
              where: { productId_warehouseId: { productId: product.id, warehouseId: primary.id } },
              create: { productId: product.id, warehouseId: primary.id, onHand: line.quantity },
              update: { onHand: { increment: line.quantity }, version: { increment: 1 } },
            });
          }
          await tx.inventoryMovement.create({ data: { productId: product.id, actorId: actor(res)?.userId, type: "RETURN_RESTOCK", quantity: line.quantity, beforeStock: product.stock, afterStock: after, reason: `Return ${ret.id} line-item inspection: resellable` } });
        }
      }
      return parsed.data.action === "refund"
        ? await tx.returnRequest.findUnique({ where: { id: ret.id }, include: { items: true, refunds: true } })
        : saved;
    });
    res.json({ success: true, returnRequest: updated });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return fail(res, 404, "Return not found.");
    if (e instanceof Error && e.message === "INVALID_TRANSITION") return fail(res, 409, "That return transition is not allowed.");
    if (e instanceof Error && e.message === "CONDITION_REQUIRED") return fail(res, 400, "Inspection condition is required.");
    if (e instanceof Error && e.message === "NOT_INSPECTED") return fail(res, 409, "Inspect the returned items before recording a refund.");
    fail(res, 500, "Unable to process return.");
  }
});

// ---------- Reviews and support ----------
router.get("/products/:id/reviews", async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({ where: { productId: routeParam(req, "id"), approved: true }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
    res.json({ success: true, reviews });
  } catch { fail(res, 500, "Unable to load reviews."); }
});

router.post("/products/:id/reviews", requireAuth, async (req, res) => {
  const parsed = z.object({ rating: z.number().int().min(1).max(5), title: z.string().max(120).optional(), comment: z.string().max(2000).optional() }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Rating must be between 1 and 5.");
  try {
    const review = await prisma.review.upsert({ where: { productId_userId: { productId: routeParam(req, "id"), userId: actor(res)!.userId } }, create: { productId: routeParam(req, "id"), userId: actor(res)!.userId, ...parsed.data }, update: { ...parsed.data, approved: false } });
    res.status(201).json({ success: true, review, message: "Review submitted for moderation." });
  } catch { fail(res, 404, "Product not found or review could not be saved."); }
});

router.get("/admin/reviews", requireAuth, requirePermission("content:write"), async (_req, res) => {
  const reviews = await prisma.review.findMany({ where: { approved: false }, include: { user: { select: { name: true } }, product: { select: { name: true } } }, orderBy: { createdAt: "asc" } });
  res.json({ success: true, reviews });
});

router.patch("/admin/reviews/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = z.object({ approved: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Provide approved true or false.");
  try { const review = await prisma.review.update({ where: { id: routeParam(req, "id") }, data: parsed.data }); res.json({ success: true, review }); }
  catch { fail(res, 404, "Review not found."); }
});

router.post("/tickets", requireAuth, async (req, res) => {
  const parsed = z.object({ subject: z.string().trim().min(3).max(150), message: z.string().trim().min(5).max(3000) }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Provide a subject and message.");
  try { const ticket = await prisma.supportTicket.create({ data: { userId: actor(res)!.userId, ...parsed.data } }); res.status(201).json({ success: true, ticket }); }
  catch { fail(res, 500, "Unable to create support ticket."); }
});

router.get("/tickets/mine", requireAuth, async (_req, res) => {
  try { const tickets = await prisma.supportTicket.findMany({ where: actor(res)?.role === "ADMIN" ? {} : { userId: actor(res)!.userId }, orderBy: { updatedAt: "desc" } }); res.json({ success: true, tickets }); }
  catch { fail(res, 500, "Unable to load tickets."); }
});

router.patch("/admin/tickets/:id/reply", requireAuth, requirePermission("support:write"), async (req, res) => {
  const parsed = z.object({ reply: z.string().trim().min(2).max(3000), status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]).default("IN_PROGRESS") }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Provide a reply.");
  try { const ticket = await prisma.supportTicket.update({ where: { id: routeParam(req, "id") }, data: { adminReply: parsed.data.reply, status: parsed.data.status } }); res.json({ success: true, ticket }); }
  catch { fail(res, 404, "Ticket not found."); }
});

export default router;
