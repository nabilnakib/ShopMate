// SHOPMATE - ORDER MANAGEMENT ROUTES
// ==========================================

import express, {
  type Router,
  type Request,
  type Response,
  type RequestHandler,
} from "express";

import { z } from "zod";

import {
  Prisma,
  OrderStatus,
} from "@prisma/client";

import { prisma } from "../prisma.js";

import {
  requireAuth,
  requirePermission,
} from "../middleware/auth.js";

// ==========================================
// EXPRESS ROUTER
// ==========================================

const router: Router = express.Router();

// ==========================================
// VALIDATION SCHEMAS
// ==========================================

const createOrderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().int().min(1).max(99),
    })
  ).min(1),

  customerName: z.string().min(2).max(100),

  customerEmail: z.string().email().max(150),

  phone: z.string().min(7).max(20),

  address: z.string().min(5).max(500),

  city: z.string().max(100).optional(),

  postalCode: z.string().max(20).optional(),

  paymentMethod: z.literal("CASH_ON_DELIVERY").default("CASH_ON_DELIVERY"),

  notes: z.string().max(500).optional(),
  shippingMethodId: z.string().uuid().optional(),
});

const updateOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
});

// ==========================================
// AUTHENTICATED USER
// ==========================================

interface AuthUser {
  userId: string;
  role: "CUSTOMER" | "ADMIN" | "CATALOG_MANAGER" | "ORDER_MANAGER" | "INVENTORY_MANAGER" | "SUPPORT_AGENT";
}

function getAuthUser(
  res: Response
): AuthUser | null {

  const user = res.locals.authUser as
    | AuthUser
    | undefined;

  if (!user) {
    return null;
  }

  return user;
}

// ==========================================
// EXPRESS PARAMETER HANDLING
// FIX FOR EXPRESS 5 TYPESCRIPT TYPES
// ==========================================

function getRouteParam(
  req: Request,
  name: string
): string | null {

  const value = req.params[name];

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  if (typeof value !== "string" || value.length === 0) {
    return null;
  }

  return value;
}

// ==========================================
// CREATE ORDER
// POST /api/orders
// ==========================================

const createOrder: RequestHandler = async (
  req,
  res
) => {

  try {

    const user = getAuthUser(res);

    if (!user) {

      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });

      return;
    }

    const validation = createOrderSchema.safeParse(
      req.body
    );

    if (!validation.success) {

      res.status(400).json({
        success: false,
        message: "Invalid order information.",
        errors: validation.error.flatten(),
      });

      return;
    }

    const data = validation.data;
    const idempotencyKey = req.header("Idempotency-Key")?.trim();
    if (idempotencyKey && (idempotencyKey.length < 8 || idempotencyKey.length > 120)) {
      res.status(400).json({ success: false, message: "Idempotency-Key must be between 8 and 120 characters." });
      return;
    }
    if (idempotencyKey) {
      const prior = await prisma.order.findFirst({ where: { idempotencyKey, userId: user.userId }, include: { items: { include: { product: true } } } });
      if (prior) {
        res.status(200).json({ success: true, message: "This order request was already processed.", order: prior });
        return;
      }
    }

    const order = await prisma.$transaction(
      async (tx) => {

        const productIds = data.items.map(
          (item) => item.productId
        );

        const uniqueProductIds = [
          ...new Set(productIds),
        ];

        if (
          uniqueProductIds.length !==
          data.items.length
        ) {

          throw new Error(
            "Duplicate products are not allowed."
          );
        }

        const products = await tx.product.findMany({

          where: {
            id: {
              in: uniqueProductIds,
            },
          },

        });

        if (
          products.length !==
          uniqueProductIds.length
        ) {

          throw new Error(
            "One or more products were not found."
          );
        }

        let total = 0;

        const orderItems: {
          productId: string;
          quantity: number;
          price: number;
        }[] = [];

        // ==================================
        // VALIDATE PRODUCTS AND STOCK
        // ==================================

        for (const item of data.items) {

          const product = products.find(
            (p) => p.id === item.productId
          );

          if (!product) {

            throw new Error(
              "Product not found."
            );

          }

          if (product.stock < item.quantity) {

            throw new Error(
              `Insufficient stock for ${product.name}.`
            );

          }

          if (
            !Number.isFinite(product.price) ||
            product.price <= 0
          ) {

            throw new Error(
              `Invalid price for ${product.name}.`
            );

          }

          total +=
            product.price * item.quantity;

          orderItems.push({

            productId: product.id,

            quantity: item.quantity,

            price: product.price,

          });

        }

        let shippingMethodId: string | undefined;
        let shippingCost = 0;
        if (data.shippingMethodId) {
          const method = await tx.shippingMethod.findFirst({ where: { id: data.shippingMethodId, active: true } });
          if (!method) throw new Error("Selected shipping method is unavailable.");
          shippingMethodId = method.id;
          shippingCost = method.basePrice;
          total += shippingCost;
        }

        if (
          !Number.isFinite(total) ||
          total <= 0
        ) {

          throw new Error(
            "Invalid order total."
          );

        }

        // Reserve stock from active warehouses when location-level inventory exists.
        // Product.stock remains the aggregate available-to-promise quantity.
        const allocations = new Map<string, { inventoryLevelId: string; quantity: number; beforeOnHand: number }[]>();
        for (const item of data.items) {
          const product = products.find(p => p.id === item.productId)!;
          const levels = await tx.inventoryLevel.findMany({
            where: { productId: product.id, warehouse: { active: true } },
            include: { warehouse: true },
            orderBy: [{ warehouse: { isPrimary: "desc" } }, { warehouse: { createdAt: "asc" } }],
          });
          if (levels.length) {
            let remaining = item.quantity;
            const chosen: { inventoryLevelId: string; quantity: number; beforeOnHand: number }[] = [];
            for (const level of levels) {
              const available = level.onHand - level.reserved;
              if (available <= 0 || remaining <= 0) continue;
              const quantity = Math.min(available, remaining);
              const reserved = await tx.inventoryLevel.updateMany({
                where: { id: level.id, reserved: level.reserved, onHand: { gte: level.reserved + quantity } },
                data: { reserved: { increment: quantity }, version: { increment: 1 } },
              });
              if (reserved.count !== 1) throw new Error("Inventory changed during reservation. Please retry.");
              chosen.push({ inventoryLevelId: level.id, quantity, beforeOnHand: level.onHand });
              remaining -= quantity;
            }
            if (remaining > 0) throw new Error(`Insufficient warehouse stock for ${product.name}.`);
            const availableUpdate = await tx.product.updateMany({
              where: { id: product.id, stock: { gte: item.quantity } },
              data: { stock: { decrement: item.quantity } },
            });
            if (availableUpdate.count !== 1) throw new Error("Product availability changed. Please retry.");
            allocations.set(product.id, chosen);
          } else {
            // Compatibility for legacy products that have not been assigned to a warehouse.
            const result = await tx.product.updateMany({
              where: { id: item.productId, stock: { gte: item.quantity } },
              data: { stock: { decrement: item.quantity } },
            });
            if (result.count !== 1) throw new Error("Product stock changed. Please try again.");
            await tx.inventoryMovement.create({
              data: {
                productId: item.productId, actorId: user.userId, type: "SALE",
                quantity: -item.quantity, beforeStock: product.stock,
                afterStock: product.stock - item.quantity, reason: "Legacy stock deducted for checkout",
              },
            });
          }
        }

        // ==================================
        // CREATE ORDER
        // ==================================

        const newOrder = await tx.order.create({

          data: {

            orderNumber:
              "SM-" + Date.now() + "-" +
              Math.floor(Math.random() * 10000),

            ...(idempotencyKey ? { idempotencyKey } : {}),
            userId: user.userId,

            total,

            shippingCost,

            status: OrderStatus.PENDING,

            customerName: data.customerName,

            customerEmail: data.customerEmail,

            phone: data.phone,

            address: data.address,

            city: data.city,

            postalCode: data.postalCode,

            paymentMethod: data.paymentMethod,

            notes: data.notes,

            ...(shippingMethodId ? { shippingMethodId } : {}),

            items: {

              create: orderItems,

            },

          },

          include: {

            items: {

              include: {

                product: true,

              },

            },

          },

        });

        for (const orderItem of newOrder.items) {
          const reserved = allocations.get(orderItem.productId) ?? [];
          for (const allocation of reserved) {
            await tx.stockReservation.create({
              data: { orderItemId: orderItem.id, inventoryLevelId: allocation.inventoryLevelId, quantity: allocation.quantity },
            });
            await tx.inventoryMovement.create({
              data: {
                productId: orderItem.productId, actorId: user.userId, type: "RESERVE",
                quantity: allocation.quantity, beforeStock: allocation.beforeOnHand,
                afterStock: allocation.beforeOnHand, reason: `Reserved for order ${newOrder.orderNumber}`,
              },
            });
          }
        }
        await tx.orderStatusHistory.create({
          data: { orderId: newOrder.id, fromStatus: null, toStatus: "PENDING", actorId: user.userId, reason: "Order placed" },
        });
        await tx.outboxEvent.create({
          data: {
            eventType: "order.placed",
            aggregateId: newOrder.id,
            payload: {
              to: newOrder.customerEmail,
              customerName: newOrder.customerName,
              orderNumber: newOrder.orderNumber,
              total: newOrder.total,
            },
          },
        });

        // ==================================
        // CLEAR USER CART
        // ==================================

        const existingCart =
          await tx.cart.findUnique({

            where: {
              userId: user.userId,
            },

          });

        if (existingCart) {

          await tx.cartItem.deleteMany({

            where: {
              cartId: existingCart.id,
            },

          });

        }

        return newOrder;

      },

      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      }

    );

    res.status(201).json({

      success: true,

      message: "Order placed successfully.",

      order,

    });

  } catch (error) {
    const retryKey = req.header("Idempotency-Key")?.trim();
    const currentUser = getAuthUser(res);
    if (retryKey && currentUser && typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const prior = await prisma.order.findFirst({ where: { idempotencyKey: retryKey, userId: currentUser.userId }, include: { items: { include: { product: true } } } });
      if (prior) {
        res.status(200).json({ success: true, message: "This order request was already processed.", order: prior });
        return;
      }
    }

    console.error(
      "Create order error:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Unable to create order.";

    res.status(400).json({

      success: false,

      message,

    });

  }

};

// ==========================================
// GET CUSTOMER ORDERS
// GET /api/orders/my-orders
// ==========================================

const getMyOrders: RequestHandler = async (
  _req,
  res
) => {

  try {

    const user = getAuthUser(res);

    if (!user) {

      res.status(401).json({

        success: false,

        message: "Authentication required.",

      });

      return;
    }

    const orders = await prisma.order.findMany({

      where: {

        userId: user.userId,

      },

      include: {
        items: { include: { product: true } },
        shipments: { include: { events: { orderBy: { createdAt: "asc" } }, items: { include: { orderItem: { include: { product: true } } } } } },
        payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      },

      orderBy: {

        createdAt: "desc",

      },

    });

    res.status(200).json({

      success: true,

      count: orders.length,

      orders,

    });

  } catch (error) {

    console.error(
      "Get customer orders error:",
      error
    );

    res.status(500).json({

      success: false,

      message: "Unable to retrieve your orders.",

    });

  }

};

// ==========================================
// GET ALL ORDERS
// GET /api/orders
// ADMIN ONLY
// ==========================================

const getOrders: RequestHandler = async (
  _req,
  res
) => {

  try {

    const orders = await prisma.order.findMany({

      include: {

        user: {

          select: {

            id: true,

            name: true,

            email: true,

          },

        },

        items: { include: { product: true } },
        shipments: { include: { events: { orderBy: { createdAt: "asc" } }, items: { include: { orderItem: { include: { product: true } } } } } },
        payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true }, orderBy: { createdAt: "desc" }, take: 1 },

      },

      orderBy: {

        createdAt: "desc",

      },

    });

    res.status(200).json({

      success: true,

      count: orders.length,

      orders,

    });

  } catch (error) {

    console.error(
      "Get all orders error:",
      error
    );

    res.status(500).json({

      success: false,

      message: "Unable to retrieve orders.",

    });

  }

};

// ==========================================
// GET SINGLE ORDER
// GET /api/orders/:id
// ==========================================

const getOrderById: RequestHandler = async (
  req,
  res
) => {

  try {

    const user = getAuthUser(res);

    if (!user) {

      res.status(401).json({

        success: false,

        message: "Authentication required.",

      });

      return;
    }

    // FIX: Safely extract route parameter.

    const id = getRouteParam(req, "id");

    if (!id) {

      res.status(400).json({

        success: false,

        message: "Invalid order ID.",

      });

      return;
    }

    const order = await prisma.order.findUnique({

      where: {

        id,

      },

      include: {

        items: {

          include: {

            product: true,

          },

        },

        user: {

          select: {

            id: true,

            name: true,

            email: true,

          },

        },
        payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
        shipments: { include: { events: { orderBy: { createdAt: "asc" } }, items: { include: { orderItem: { include: { product: true } } } } } },
        statusHistory: { orderBy: { createdAt: "asc" } },
        returns: { include: { items: true, refunds: true }, orderBy: { createdAt: "desc" } },

      },

    });

    if (!order) {

      res.status(404).json({

        success: false,

        message: "Order not found.",

      });

      return;
    }

    if (
      order.userId !== user.userId &&
      user.role !== "ADMIN"
    ) {

      res.status(403).json({

        success: false,

        message: "You cannot access this order.",

      });

      return;
    }

    res.status(200).json({

      success: true,

      order,

    });

  } catch (error) {

    console.error(
      "Get order details error:",
      error
    );

    res.status(500).json({

      success: false,

      message: "Unable to retrieve order details.",

    });

  }

};

// ==========================================
// UPDATE ORDER STATUS
// PATCH /api/orders/:id/status
// ADMIN ONLY
// ==========================================

const updateOrderStatus: RequestHandler = async (
  req,
  res
) => {

  try {

    // FIX: Safely extract route parameter.

    const id = getRouteParam(req, "id");

    if (!id) {

      res.status(400).json({

        success: false,

        message: "Invalid order ID.",

      });

      return;
    }

    const validation =
      updateOrderStatusSchema.safeParse(
        req.body
      );

    if (!validation.success) {

      res.status(400).json({

        success: false,

        message: "Invalid order status.",

        errors: validation.error.flatten(),

      });

      return;
    }

    const existingOrder =
      await prisma.order.findUnique({

        where: {
          id,
        },

      });

    if (!existingOrder) {

      res.status(404).json({

        success: false,

        message: "Order not found.",

      });

      return;
    }

    const allowed: Record<OrderStatus, OrderStatus[]> = {
      PENDING: ["PROCESSING", "CANCELLED"],
      PROCESSING: ["SHIPPED"],
      SHIPPED: ["DELIVERED"],
      DELIVERED: [],
      CANCELLED: [],
    };
    const nextStatus = validation.data.status;
    if (nextStatus === "PROCESSING" && existingOrder.paymentMethod === "ONLINE_PAYMENT") {
      const paidAttempt = await prisma.paymentAttempt.findFirst({ where: { orderId: id, status: "PAID" } });
      if (!paidAttempt) {
        res.status(409).json({ success: false, message: "This online order cannot be processed until its payment is verified." });
        return;
      }
    }
    if (!allowed[existingOrder.status].includes(nextStatus)) {
      res.status(409).json({ success: false, message: `Cannot change order from ${existingOrder.status} to ${nextStatus}.` });
      return;
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id },
        data: { status: nextStatus, ...(nextStatus === "DELIVERED" ? { deliveredAt: new Date() } : {}) },
        include: { items: { include: { product: true } } },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: id, fromStatus: existingOrder.status, toStatus: nextStatus, actorId: (res.locals.authUser as AuthUser | undefined)?.userId, reason: "Admin status update" },
      });
      if (nextStatus === "PROCESSING") {
        const reservations = await tx.stockReservation.findMany({
          where: { orderItem: { orderId: id }, status: "ACTIVE" },
          include: { orderItem: true, inventoryLevel: true },
        });
        for (const reservation of reservations) {
          const level = reservation.inventoryLevel;
          const committed = await tx.inventoryLevel.updateMany({
            where: { id: level.id, reserved: { gte: reservation.quantity }, onHand: { gte: reservation.quantity } },
            data: { reserved: { decrement: reservation.quantity }, onHand: { decrement: reservation.quantity }, version: { increment: 1 } },
          });
          if (committed.count !== 1) throw new Error("Could not commit reserved stock; inventory requires reconciliation.");
          await tx.stockReservation.update({ where: { id: reservation.id }, data: { status: "COMMITTED" } });
          await tx.inventoryMovement.create({ data: {
            productId: reservation.orderItem.productId, actorId: (res.locals.authUser as AuthUser | undefined)?.userId,
            type: "COMMIT", quantity: -reservation.quantity, beforeStock: level.onHand,
            afterStock: level.onHand - reservation.quantity, reason: `Reservation committed for order ${updated.orderNumber}`,
          }});
        }
      }
      if (nextStatus === "CANCELLED") {
        for (const item of updated.items) {
          const activeReservations = await tx.stockReservation.findMany({
            where: { orderItemId: item.id, status: "ACTIVE" }, include: { inventoryLevel: true },
          });
          if (activeReservations.length) {
            for (const reservation of activeReservations) {
              const level = reservation.inventoryLevel;
              const released = await tx.inventoryLevel.updateMany({
                where: { id: level.id, reserved: { gte: reservation.quantity } },
                data: { reserved: { decrement: reservation.quantity }, version: { increment: 1 } },
              });
              if (released.count !== 1) throw new Error("Could not release reserved stock; inventory requires reconciliation.");
              await tx.stockReservation.update({ where: { id: reservation.id }, data: { status: "RELEASED" } });
              await tx.inventoryMovement.create({ data: {
                productId: item.productId, actorId: (res.locals.authUser as AuthUser | undefined)?.userId,
                type: "RELEASE", quantity: reservation.quantity, beforeStock: level.onHand,
                afterStock: level.onHand, reason: `Reservation released for cancelled order ${updated.orderNumber}`,
              }});
            }
            await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
          } else {
            const product = await tx.product.findUnique({ where: { id: item.productId } });
            if (!product) continue;
            const after = product.stock + item.quantity;
            await tx.product.update({ where: { id: product.id }, data: { stock: after } });
            await tx.inventoryMovement.create({ data: {
              productId: product.id, actorId: (res.locals.authUser as AuthUser | undefined)?.userId, type: "ADJUSTMENT", quantity: item.quantity,
              beforeStock: product.stock, afterStock: after, reason: `Stock released for cancelled order ${updated.orderNumber}`,
            }});
          }
        }
      }
      return updated;
    });

    res.status(200).json({

      success: true,

      message: "Order status updated successfully.",

      order: updatedOrder,

    });

  } catch (error) {

    console.error(
      "Update order status error:",
      error
    );

    res.status(500).json({

      success: false,

      message: "Unable to update order status.",

    });

  }

};

// ==========================================
// ROUTE REGISTRATION
// ==========================================

// All order routes require authentication.

router.use(requireAuth);

// ==========================================
// CUSTOMER ROUTES
// ==========================================

// CREATE ORDER

router.post(
  "/",
  createOrder
);

// CUSTOMER ORDER HISTORY

router.get(
  "/my-orders",
  getMyOrders
);

// ==========================================
// ADMIN ROUTES
// ==========================================

// GET ALL ORDERS

router.get(
  "/",
  requirePermission("orders:read"),
  getOrders
);

// UPDATE ORDER STATUS

router.patch(
  "/:id/status",
  requirePermission("orders:write"),
  updateOrderStatus
);

// ==========================================
// SINGLE ORDER DETAILS
// ==========================================

router.get(
  "/:id",
  getOrderById
);

// ==========================================
// EXPORT ROUTER
// ==========================================

export default router;