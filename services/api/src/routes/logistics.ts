import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

const router: import("express").Router = Router();
const id = (v: unknown) => typeof v === "string" ? v : "";
const actor = (res: Response) => (res.locals.authUser as { userId: string }).userId;
const error = (res: Response, status: number, message: string) => res.status(status).json({ success: false, message });

router.get("/shipping-methods", async (_req, res) => {
  const methods = await prisma.shippingMethod.findMany({ where: { active: true }, orderBy: { basePrice: "asc" }, include: { rates: true } });
  res.json({ success: true, methods });
});
router.get("/admin/shipping-methods", requireAuth, requirePermission("inventory:write"), async (_req, res) => {
  const methods = await prisma.shippingMethod.findMany({ include: { rates: true }, orderBy: { name: "asc" } });
  res.json({ success: true, methods });
});
router.post("/admin/shipping-methods", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9_-]+$/), name: z.string().trim().min(2).max(100), description: z.string().max(500).optional(), minDays: z.number().int().min(0).max(60).default(1), maxDays: z.number().int().min(1).max(90).default(5), basePrice: z.number().min(0).max(100000).default(0), active: z.boolean().default(true) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid shipping method.");
  try { const method = await prisma.shippingMethod.create({ data: parsed.data }); await prisma.auditLog.create({ data: { actorId: actor(res), action: "shipping_method.create", entityType: "ShippingMethod", entityId: method.id, afterData: { code: method.code, name: method.name } } }); res.status(201).json({ success: true, method }); }
  catch { return error(res, 409, "Shipping method code already exists."); }
});
router.patch("/admin/shipping-methods/:id", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100).optional(), description: z.string().max(500).nullable().optional(), minDays: z.number().int().min(0).max(60).optional(), maxDays: z.number().int().min(1).max(90).optional(), basePrice: z.number().min(0).max(100000).optional(), active: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid shipping method update.");
  try { const method = await prisma.shippingMethod.update({ where: { id: id(req.params.id) }, data: parsed.data }); res.json({ success: true, method }); }
  catch { return error(res, 404, "Shipping method not found."); }
});
router.post("/admin/shipping-methods/:id/rates", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ zone: z.string().trim().min(2).max(40).default("DEFAULT"), minWeightGrams: z.number().int().min(0), maxWeightGrams: z.number().int().positive().nullable().optional(), price: z.number().min(0).max(100000) }).safeParse(req.body);
  if (!parsed.success || (parsed.data.maxWeightGrams != null && parsed.data.maxWeightGrams <= parsed.data.minWeightGrams)) return error(res, 400, "Invalid shipping weight band.");
  try { const rate = await prisma.shippingRate.create({ data: { ...parsed.data, shippingMethodId: id(req.params.id) } }); res.status(201).json({ success: true, rate }); }
  catch { return error(res, 404, "Shipping method not found."); }
});

router.get("/admin/warehouses", requireAuth, requirePermission("inventory:write"), async (_req, res) => {
  const warehouses = await prisma.warehouse.findMany({ include: { _count: { select: { levels: true } } }, orderBy: [{ isPrimary: "desc" }, { name: "asc" }] });
  res.json({ success: true, warehouses });
});
router.post("/admin/warehouses", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/), name: z.string().trim().min(2).max(100), address: z.string().max(200).optional(), city: z.string().max(100).optional(), region: z.string().max(100).optional(), country: z.string().min(2).max(80).default("Bangladesh"), isPrimary: z.boolean().default(false) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid warehouse details.");
  try {
    const warehouse = await prisma.$transaction(async tx => {
      if (parsed.data.isPrimary) await tx.warehouse.updateMany({ data: { isPrimary: false } });
      const created = await tx.warehouse.create({ data: parsed.data });
      await tx.auditLog.create({ data: { actorId: actor(res), action: "warehouse.create", entityType: "Warehouse", entityId: created.id, afterData: { code: created.code, name: created.name } } });
      return created;
    });
    res.status(201).json({ success: true, warehouse });
  } catch { return error(res, 409, "Warehouse code already exists."); }
});
router.patch("/admin/warehouses/:id", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100).optional(), address: z.string().max(200).nullable().optional(), city: z.string().max(100).nullable().optional(), region: z.string().max(100).nullable().optional(), active: z.boolean().optional(), isPrimary: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid warehouse update.");
  try {
    const warehouse = await prisma.$transaction(async tx => {
      const existing = await tx.warehouse.findUnique({ where: { id: id(req.params.id) }, include: { levels: true } });
      if (!existing) throw new Error("NOT_FOUND");
      if (parsed.data.active === false && existing.levels.some(level => level.reserved > 0)) throw new Error("RESERVATIONS_ACTIVE");
      if (parsed.data.isPrimary) await tx.warehouse.updateMany({ data: { isPrimary: false } });
      const saved = await tx.warehouse.update({ where: { id: existing.id }, data: parsed.data });
      if (parsed.data.active !== undefined && parsed.data.active !== existing.active) {
        for (const productId of new Set(existing.levels.map(level => level.productId))) {
          const levels = await tx.inventoryLevel.findMany({ where: { productId, warehouse: { active: true } } });
          const available = levels.reduce((sum, level) => sum + level.onHand - level.reserved, 0);
          await tx.product.update({ where: { id: productId }, data: { stock: available } });
        }
      }
      await tx.auditLog.create({ data: { actorId: actor(res), action: "warehouse.update", entityType: "Warehouse", entityId: saved.id, beforeData: { active: existing.active, isPrimary: existing.isPrimary }, afterData: { active: saved.active, isPrimary: saved.isPrimary } } });
      return saved;
    });
    res.json({ success: true, warehouse });
  } catch (e) {
    if (e instanceof Error && e.message === "RESERVATIONS_ACTIVE") return error(res, 409, "Warehouse cannot be deactivated while stock is reserved.");
    if (e instanceof Error && e.message === "NOT_FOUND") return error(res, 404, "Warehouse not found.");
    return error(res, 404, "Warehouse update failed.");
  }
});
router.get("/admin/inventory/levels", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const levels = await prisma.inventoryLevel.findMany({
    where: { ...(req.query.warehouseId ? { warehouseId: String(req.query.warehouseId) } : {}), ...(req.query.lowStock === "true" ? { onHand: { lte: 5 } } : {}) },
    include: { product: { select: { id: true, name: true, stock: true } }, warehouse: { select: { id: true, code: true, name: true } } },
    orderBy: [{ warehouse: { name: "asc" } }, { product: { name: "asc" } }],
  });
  res.json({ success: true, levels });
});
router.post("/admin/inventory/levels/adjust", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ productId: z.string().uuid(), warehouseId: z.string().uuid(), change: z.number().int().min(-100000).max(100000).refine(n => n !== 0), reason: z.string().trim().min(3).max(250) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Product, warehouse, non-zero adjustment and reason are required.");
  try {
    const result = await prisma.$transaction(async tx => {
      const [product, warehouse] = await Promise.all([tx.product.findUnique({ where: { id: parsed.data.productId } }), tx.warehouse.findUnique({ where: { id: parsed.data.warehouseId } })]);
      if (!product || !warehouse || !warehouse.active) throw new Error("NOT_FOUND");
      const level = await tx.inventoryLevel.upsert({ where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } }, create: { productId: product.id, warehouseId: warehouse.id }, update: {} });
      const after = level.onHand + parsed.data.change;
      if (after < level.reserved) throw new Error("RESERVED");
      const updated = await tx.inventoryLevel.update({ where: { id: level.id }, data: { onHand: after, version: { increment: 1 } } });
      const allLevels = await tx.inventoryLevel.findMany({ where: { productId: product.id, warehouse: { active: true } } });
      const availableTotal = allLevels.reduce((total, row) => total + row.onHand - row.reserved, 0);
      await tx.product.update({ where: { id: product.id }, data: { stock: availableTotal } });
      await tx.inventoryMovement.create({ data: { productId: product.id, actorId: actor(res), type: parsed.data.change > 0 ? "RESTOCK" : "ADJUSTMENT", quantity: parsed.data.change, beforeStock: level.onHand, afterStock: after, reason: `${warehouse.code}: ${parsed.data.reason}` } });
      await tx.auditLog.create({ data: { actorId: actor(res), action: "inventory.adjust", entityType: "InventoryLevel", entityId: updated.id, beforeData: { onHand: level.onHand, reserved: level.reserved }, afterData: { onHand: updated.onHand, reserved: updated.reserved, reason: parsed.data.reason } } });
      return updated;
    }, { isolationLevel: "Serializable" });
    res.json({ success: true, level: result });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return error(res, 404, "Product or active warehouse not found.");
    if (e instanceof Error && e.message === "RESERVED") return error(res, 409, "Adjustment cannot reduce stock below reserved quantity.");
    return error(res, 409, "Inventory changed concurrently or adjustment failed; retry.");
  }
});
router.post("/admin/inventory/transfer", requireAuth, requirePermission("inventory:write"), async (req, res) => {
  const parsed = z.object({ productId: z.string().uuid(), fromWarehouseId: z.string().uuid(), toWarehouseId: z.string().uuid(), quantity: z.number().int().positive().max(100000), reason: z.string().trim().min(3).max(250) }).safeParse(req.body);
  if (!parsed.success || parsed.data.fromWarehouseId === parsed.data.toWarehouseId) return error(res, 400, "Provide distinct warehouses, product and positive quantity.");
  try {
    const result = await prisma.$transaction(async tx => {
      const product = await tx.product.findUnique({ where: { id: parsed.data.productId } });
      const warehouses = await tx.warehouse.findMany({ where: { id: { in: [parsed.data.fromWarehouseId, parsed.data.toWarehouseId] }, active: true } });
      if (!product || warehouses.length !== 2) throw new Error("NOT_FOUND");
      const [from, to] = await Promise.all([
        tx.inventoryLevel.upsert({ where: { productId_warehouseId: { productId: product.id, warehouseId: parsed.data.fromWarehouseId } }, create: { productId: product.id, warehouseId: parsed.data.fromWarehouseId }, update: {} }),
        tx.inventoryLevel.upsert({ where: { productId_warehouseId: { productId: product.id, warehouseId: parsed.data.toWarehouseId } }, create: { productId: product.id, warehouseId: parsed.data.toWarehouseId }, update: {} }),
      ]);
      if (from.onHand - from.reserved < parsed.data.quantity) throw new Error("STOCK");
      await tx.inventoryLevel.update({ where: { id: from.id }, data: { onHand: { decrement: parsed.data.quantity }, version: { increment: 1 } } });
      await tx.inventoryLevel.update({ where: { id: to.id }, data: { onHand: { increment: parsed.data.quantity }, version: { increment: 1 } } });
      const allLevels = await tx.inventoryLevel.findMany({ where: { productId: product.id, warehouse: { active: true } } });
      const availableTotal = allLevels.reduce((total, row) => total + row.onHand - row.reserved, 0);
      await tx.product.update({ where: { id: product.id }, data: { stock: availableTotal } });
      await tx.inventoryMovement.createMany({ data: [
        { productId: product.id, actorId: actor(res), type: "TRANSFER_OUT", quantity: -parsed.data.quantity, beforeStock: from.onHand, afterStock: from.onHand - parsed.data.quantity, reason: `${parsed.data.reason} → ${parsed.data.toWarehouseId}` },
        { productId: product.id, actorId: actor(res), type: "TRANSFER_IN", quantity: parsed.data.quantity, beforeStock: to.onHand, afterStock: to.onHand + parsed.data.quantity, reason: `${parsed.data.reason} ← ${parsed.data.fromWarehouseId}` },
      ] });
      await tx.auditLog.create({ data: { actorId: actor(res), action: "inventory.transfer", entityType: "Product", entityId: product.id, afterData: { fromWarehouseId: from.id, toWarehouseId: to.id, quantity: parsed.data.quantity } } });
      return { fromWarehouse: from.id, toWarehouse: to.id, quantity: parsed.data.quantity };
    }, { isolationLevel: "Serializable" });
    res.json({ success: true, transfer: result });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return error(res, 404, "Product not found.");
    if (e instanceof Error && e.message === "STOCK") return error(res, 409, "Insufficient available stock at source warehouse.");
    return error(res, 409, "Transfer failed due to a concurrent inventory update; retry.");
  }
});

export default router;


// Shipment execution, tracking history, and return/RMA workflow.
const shipmentSchema = z.object({
  orderId: z.string().uuid(),
  carrier: z.string().trim().min(2).max(80),
  trackingNumber: z.string().trim().min(3).max(100),
  items: z.array(z.object({ orderItemId: z.string().uuid(), quantity: z.number().int().positive().max(999) })).min(1),
});
const shipmentStatusSchema = z.enum(["LABEL_CREATED","PICKED_UP","IN_TRANSIT","OUT_FOR_DELIVERY","DELIVERED","EXCEPTION","RETURNED_TO_SENDER"]);
const returnStatusSchema = z.enum(["APPROVED","REJECTED","RECEIVED","INSPECTED","REFUNDED","CLOSED"]);

router.get("/admin/shipments", requireAuth, requirePermission("orders:read"), async (_req, res) => {
  const shipments = await prisma.shipment.findMany({
    include: { order: { select: { id: true, orderNumber: true, customerName: true } },
      events: { orderBy: { createdAt: "asc" } },
      items: { include: { orderItem: { include: { product: { select: { name: true } } } } } } },
    orderBy: { createdAt: "desc" },
  });
  res.json({ success: true, shipments });
});

router.post("/admin/shipments", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = shipmentSchema.safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Provide an order, carrier, unique tracking number and shipment items.");
  try {
    const shipment = await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: parsed.data.orderId }, include: { items: true } });
      if (!order || ["CANCELLED"].includes(order.status)) throw new Error("ORDER");
      const orderItems = new Map(order.items.map(item => [item.id, item]));
      const alreadyShipped = await tx.shipmentItem.findMany({ where: { orderItem: { orderId: order.id } } });
      const used = new Map<string, number>();
      for (const row of alreadyShipped) used.set(row.orderItemId, (used.get(row.orderItemId) ?? 0) + row.quantity);
      for (const row of parsed.data.items) {
        const item = orderItems.get(row.orderItemId);
        if (!item || (used.get(row.orderItemId) ?? 0) + row.quantity > item.quantity) throw new Error("QUANTITY");
      }
      const created = await tx.shipment.create({
        data: { orderId: order.id, carrier: parsed.data.carrier, trackingNumber: parsed.data.trackingNumber,
          items: { create: parsed.data.items } ,
          events: { create: { status: "LABEL_CREATED", description: "Shipment label created." } } },
        include: { items: true, events: true },
      });
      await tx.auditLog.create({ data: { actorId: actor(res), action: "shipment.create", entityType: "Shipment", entityId: created.id,
        afterData: { orderId: order.id, trackingNumber: created.trackingNumber, itemCount: created.items.length } } });
      return created;
    }, { isolationLevel: "Serializable" });
    res.status(201).json({ success: true, shipment });
  } catch (e) {
    if (e instanceof Error && e.message === "ORDER") return error(res, 404, "Active order not found.");
    if (e instanceof Error && e.message === "QUANTITY") return error(res, 409, "Shipment quantity exceeds the unshipped quantity for an order item.");
    return error(res, 409, "Shipment could not be created; check that the tracking number is unique.");
  }
});

router.post("/admin/shipments/:id/events", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = z.object({ status: shipmentStatusSchema, description: z.string().trim().min(3).max(250), location: z.string().trim().max(120).optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid tracking event.");
  try {
    const result = await prisma.$transaction(async tx => {
      const shipment = await tx.shipment.findUnique({ where: { id: id(req.params.id) }, include: { order: true } });
      if (!shipment) throw new Error("NOT_FOUND");
      const now = new Date();
      const updated = await tx.shipment.update({ where: { id: shipment.id }, data: {
        status: parsed.data.status,
        ...(parsed.data.status === "PICKED_UP" && !shipment.shippedAt ? { shippedAt: now } : {}),
        ...(parsed.data.status === "DELIVERED" ? { deliveredAt: now } : {}),
        events: { create: parsed.data },
      }, include: { events: { orderBy: { createdAt: "asc" } } } });
      const siblings = await tx.shipment.findMany({ where: { orderId: shipment.orderId } });
      if (siblings.length && siblings.every(s => s.id === shipment.id ? parsed.data.status === "DELIVERED" : s.status === "DELIVERED")) {
        await tx.order.update({ where: { id: shipment.orderId }, data: { status: "DELIVERED", deliveredAt: now } });
      } else if (shipment.order.status === "PENDING" || shipment.order.status === "PROCESSING") {
        await tx.order.update({ where: { id: shipment.orderId }, data: { status: "SHIPPED" } });
      }
      await tx.auditLog.create({ data: { actorId: actor(res), action: "shipment.tracking_event", entityType: "Shipment", entityId: shipment.id,
        afterData: { status: parsed.data.status, location: parsed.data.location } } });
      return updated;
    });
    res.json({ success: true, shipment: result });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return error(res, 404, "Shipment not found.");
    return error(res, 409, "Tracking event could not be recorded.");
  }
});

router.get("/admin/returns", requireAuth, requirePermission("orders:read"), async (_req, res) => {
  const returns = await prisma.returnRequest.findMany({
    include: { order: { select: { orderNumber: true, customerName: true, customerEmail: true } },
      user: { select: { name: true, email: true } }, items: { include: { orderItem: { include: { product: true } } } }, refunds: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ success: true, returns });
});

router.post("/orders/:orderId/returns", requireAuth, async (req, res) => {
  const user = res.locals.authUser as { userId: string; role: string };
  if (user.role !== "CUSTOMER") return error(res, 403, "Customer account required.");
  const parsed = z.object({ reason: z.string().trim().min(3).max(120), details: z.string().trim().max(1000).optional(),
    items: z.array(z.object({ orderItemId: z.string().uuid(), quantity: z.number().int().positive().max(99) })).min(1) }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Provide a reason and at least one valid item.");
  try {
    const request = await prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id: id(req.params.orderId), userId: user.userId }, include: { items: true } });
      if (!order || order.status !== "DELIVERED") throw new Error("ORDER");
      const itemsById = new Map(order.items.map(item => [item.id, item]));
      const existing = await tx.returnItem.findMany({ where: { orderItem: { orderId: order.id }, returnRequest: { status: { notIn: ["REJECTED","CLOSED"] } } } });
      const returned = new Map<string, number>();
      for (const row of existing) returned.set(row.orderItemId, (returned.get(row.orderItemId) ?? 0) + row.quantity);
      for (const row of parsed.data.items) {
        const item = itemsById.get(row.orderItemId);
        if (!item || (returned.get(row.orderItemId) ?? 0) + row.quantity > item.quantity) throw new Error("QUANTITY");
      }
      return tx.returnRequest.create({ data: { orderId: order.id, userId: user.userId, reason: parsed.data.reason, details: parsed.data.details,
        items: { create: parsed.data.items } }, include: { items: { include: { orderItem: { include: { product: true } } } } } });
    }, { isolationLevel: "Serializable" });
    res.status(201).json({ success: true, returnRequest: request });
  } catch (e) {
    if (e instanceof Error && e.message === "ORDER") return error(res, 409, "Returns can only be requested for your delivered orders.");
    if (e instanceof Error && e.message === "QUANTITY") return error(res, 409, "Requested return quantity exceeds the quantity eligible for return.");
    return error(res, 409, "Return request could not be created.");
  }
});

router.get("/my/returns", requireAuth, async (_req, res) => {
  const user = res.locals.authUser as { userId: string };
  const returns = await prisma.returnRequest.findMany({
    where: { userId: user.userId },
    include: {
      items: { include: { orderItem: { include: { product: { select: { name: true, image: true } } } } } },
      refunds: true,
      order: { select: { orderNumber: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ success: true, returns });
});

router.patch("/admin/returns/:id/status", requireAuth, requirePermission("orders:write"), async (req, res) => {
  const parsed = z.object({ status: returnStatusSchema, inspectedCondition: z.enum(["RESTOCKABLE","DAMAGED","UNSELLABLE"]).optional(), refundAmount: z.number().min(0).max(10000000).optional(), reference: z.string().trim().max(120).optional() }).safeParse(req.body);
  if (!parsed.success) return error(res, 400, "Invalid return workflow update.");
  try {
    const updated = await prisma.$transaction(async tx => {
      const current = await tx.returnRequest.findUnique({ where: { id: id(req.params.id) }, include: { items: { include: { orderItem: true } } } });
      if (!current) throw new Error("NOT_FOUND");
      const allowed: Record<string, string[]> = {
        REQUESTED: ["APPROVED","REJECTED"], APPROVED: ["RECEIVED"], RECEIVED: ["INSPECTED"], INSPECTED: ["REFUNDED","CLOSED"], REFUNDED: ["CLOSED"],
      };
      if (!allowed[current.status]?.includes(parsed.data.status)) throw new Error("TRANSITION");
      if (parsed.data.status === "INSPECTED" && !parsed.data.inspectedCondition) throw new Error("INSPECTION");
      if (parsed.data.status === "REFUNDED" && parsed.data.refundAmount === undefined) throw new Error("REFUND");
      if (parsed.data.status === "INSPECTED" && parsed.data.inspectedCondition === "RESTOCKABLE") {
        for (const row of current.items) {
          const product = await tx.product.findUnique({ where: { id: row.orderItem.productId } });
          if (!product) continue;
          const level = await tx.inventoryLevel.findFirst({ where: { productId: product.id, warehouse: { active: true } }, include: { warehouse: true }, orderBy: { warehouse: { isPrimary: "desc" } } });
          if (level) {
            await tx.inventoryLevel.update({ where: { id: level.id }, data: { onHand: { increment: row.quantity }, version: { increment: 1 } } });
            const levels = await tx.inventoryLevel.findMany({ where: { productId: product.id, warehouse: { active: true } } });
            await tx.product.update({ where: { id: product.id }, data: { stock: levels.reduce((sum, l) => sum + l.onHand - l.reserved, 0) } });
          } else {
            await tx.product.update({ where: { id: product.id }, data: { stock: { increment: row.quantity } } });
          }
          await tx.inventoryMovement.create({ data: { productId: product.id, actorId: actor(res), type: "RETURN_RESTOCK", quantity: row.quantity,
            beforeStock: product.stock, afterStock: product.stock + row.quantity, reason: `Restock from return ${current.id}` } });
        }
      }
      if (parsed.data.status === "REFUNDED") {
        await tx.refundRecord.create({ data: { returnRequestId: current.id, amount: parsed.data.refundAmount!, status: "RECORDED_NO_MONEY_MOVEMENT", reference: parsed.data.reference } });
      }
      const saved = await tx.returnRequest.update({ where: { id: current.id }, data: {
        status: parsed.data.status,
        ...(parsed.data.inspectedCondition ? { inspectedCondition: parsed.data.inspectedCondition } : {}),
        ...(parsed.data.refundAmount !== undefined ? { refundAmount: parsed.data.refundAmount } : {}),
      }, include: { items: true, refunds: true } });
      await tx.auditLog.create({ data: { actorId: actor(res), action: "return.status_update", entityType: "ReturnRequest", entityId: current.id,
        beforeData: { status: current.status }, afterData: { status: saved.status, inspectedCondition: saved.inspectedCondition, refundAmount: saved.refundAmount } } });
      return saved;
    }, { isolationLevel: "Serializable" });
    res.json({ success: true, returnRequest: updated, note: parsed.data.status === "REFUNDED" ? "Refund status recorded for workflow testing; no money was moved." : undefined });
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return error(res, 404, "Return request not found.");
    if (e instanceof Error && e.message === "TRANSITION") return error(res, 409, "That return status transition is not allowed.");
    if (e instanceof Error && e.message === "INSPECTION") return error(res, 400, "Choose an inspection condition.");
    if (e instanceof Error && e.message === "REFUND") return error(res, 400, "Provide the simulated refund amount.");
    return error(res, 409, "Return workflow update failed.");
  }
});
