import express, {
  type Router as ExpressRouter,
  type Request,
  type Response,
} from "express";

import { z } from "zod";

import { prisma } from "../prisma.js";

import {
  requireAuth,
  requirePermission,
} from "../middleware/auth.js";

// ==========================================
// INITIALIZE ROUTER
// ==========================================

const router: ExpressRouter = express.Router();

// ==========================================
// PRODUCT ID VALIDATION
// EXPRESS 5 COMPATIBILITY
// ==========================================

function getProductId(req: Request): string | null {
  const rawId: unknown = req.params.id;

  if (typeof rawId !== "string" || rawId.trim().length === 0) {
    return null;
  }

  return rawId.trim();
}

// ==========================================
// VALIDATION SCHEMAS
// ==========================================

const productSchema = z.object({
  name: z.string().trim().min(2).max(150),

  description: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional(),

  price: z.number().positive(),

  image: z
    .string()
    .trim()
    .nullable()
    .optional(),

  category: z.string().trim().min(2).max(100),

  stock: z.number().int().min(0).default(0),
});

const updateProductSchema = productSchema
  .omit({ stock: true })
  .partial();

const stockSchema = z.object({
  stock: z.number().int().min(0),
});

// ==========================================
// 1. GET ALL PRODUCTS
// PUBLIC ACCESS
// ==========================================

router.get(
  "/",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const requestedPage = Number(req.query.page) || 1;

      const requestedLimit = Number(req.query.limit) || 12;

      const page = Math.max(
        1,
        Math.floor(requestedPage)
      );

      const limit = Math.min(
        50,
        Math.max(1, Math.floor(requestedLimit))
      );

      const search =
        typeof req.query.search === "string"
          ? req.query.search.trim()
          : "";

      const category =
        typeof req.query.category === "string"
          ? req.query.category.trim()
          : "";

      const where = {
        ...(category ? { category } : {}),

        ...(search
          ? {
              OR: [
                {
                  name: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  description: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            }
          : {}),
      };

      const [products, total] = await Promise.all([
        prisma.product.findMany({
          where,
          orderBy: {
            createdAt: "desc",
          },
          skip: (page - 1) * limit,
          take: limit,
        }),

        prisma.product.count({
          where,
        }),
      ]);

      res.status(200).json({
        success: true,

        products,

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });

    } catch (error) {
      console.error("Get products error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to retrieve products.",
      });
    }
  }
);

// ==========================================
// 2. GET SINGLE PRODUCT
// PUBLIC ACCESS
// ==========================================

router.get(
  "/:id",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const productId = getProductId(req);

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID.",
        });
        return;
      }

      const product = await prisma.product.findUnique({
        where: {
          id: productId,
        },
      });

      if (!product) {
        res.status(404).json({
          success: false,
          message: "Product not found.",
        });
        return;
      }

      res.status(200).json({
        success: true,
        product,
      });

    } catch (error) {
      console.error("Get single product error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to retrieve product.",
      });
    }
  }
);

// ==========================================
// 3. CREATE PRODUCT
// ADMIN ACCESS ONLY
// ==========================================

router.post(
  "/",
  requireAuth,
  requirePermission("catalog:write"),

  async (req: Request, res: Response): Promise<void> => {
    try {
      const validation = productSchema.safeParse(req.body);

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: "Invalid product information.",
          errors: validation.error.flatten(),
        });
        return;
      }

      const product = await prisma.$transaction(async tx => {
        const product = await tx.product.create({ data: validation.data });
        const warehouse = await tx.warehouse.findFirst({ where: { active: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
        if (warehouse) {
          await tx.inventoryLevel.create({ data: { productId: product.id, warehouseId: warehouse.id, onHand: product.stock } });
        }
        return product;
      });

      res.status(201).json({
        success: true,
        message: "Product created successfully.",
        product,
      });

    } catch (error) {
      console.error("Create product error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to create product.",
      });
    }
  }
);

// ==========================================
// 4. UPDATE PRODUCT
// ADMIN ACCESS ONLY
// ==========================================

router.patch(
  "/:id",
  requireAuth,
  requirePermission("catalog:write"),

  async (req: Request, res: Response): Promise<void> => {
    try {
      const productId = getProductId(req);

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID.",
        });
        return;
      }

      const validation = updateProductSchema.safeParse(req.body);

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: "Invalid product information.",
          errors: validation.error.flatten(),
        });
        return;
      }

      if (Object.keys(validation.data).length === 0) {
        res.status(400).json({
          success: false,
          message: "Provide at least one field to update.",
        });
        return;
      }

      const product = await prisma.product.update({
        where: {
          id: productId,
        },

        data: validation.data,
      });

      res.status(200).json({
        success: true,
        message: "Product updated successfully.",
        product,
      });

    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2025"
      ) {
        res.status(404).json({
          success: false,
          message: "Product not found.",
        });
        return;
      }

      console.error("Update product error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update product.",
      });
    }
  }
);

// ==========================================
// 5. DELETE PRODUCT
// ADMIN ACCESS ONLY
// ==========================================

router.delete(
  "/:id",
  requireAuth,
  requirePermission("catalog:write"),

  async (req: Request, res: Response): Promise<void> => {
    try {
      const productId = getProductId(req);

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID.",
        });
        return;
      }

      await prisma.product.delete({
        where: {
          id: productId,
        },
      });

      res.status(200).json({
        success: true,
        message: "Product deleted successfully.",
      });

    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error
      ) {
        if (error.code === "P2025") {
          res.status(404).json({
            success: false,
            message: "Product not found.",
          });
          return;
        }

        if (error.code === "P2003") {
          res.status(409).json({
            success: false,
            message:
              "Product cannot be deleted because it is referenced by an order.",
          });
          return;
        }
      }

      console.error("Delete product error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to delete product.",
      });
    }
  }
);

// ==========================================
// 6. UPDATE PRODUCT STOCK
// ADMIN ACCESS ONLY
// ==========================================

router.patch(
  "/:id/stock",
  requireAuth,
  requirePermission("inventory:write"),

  async (req: Request, res: Response): Promise<void> => {
    try {
      const productId = getProductId(req);

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID.",
        });
        return;
      }

      const validation = stockSchema.safeParse(req.body);

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: "Stock must be a non-negative integer.",
          errors: validation.error.flatten(),
        });
        return;
      }

      const product = await prisma.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({ where: { id: productId } });
        if (!existing) throw new Error("PRODUCT_NOT_FOUND");
        const updated = await tx.product.update({
          where: { id: productId },
          data: { stock: validation.data.stock },
        });
        const primaryWarehouse = await tx.warehouse.findFirst({ where: { active: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
        if (primaryWarehouse) {
          const [primaryLevel, otherLevels] = await Promise.all([
            tx.inventoryLevel.findUnique({ where: { productId_warehouseId: { productId, warehouseId: primaryWarehouse.id } } }),
            tx.inventoryLevel.findMany({ where: { productId, warehouse: { active: true }, NOT: { warehouseId: primaryWarehouse.id } } }),
          ]);
          const reserved = primaryLevel?.reserved ?? 0;
          const otherAvailable = otherLevels.reduce((sum, level) => sum + level.onHand - level.reserved, 0);
          const targetPrimaryOnHand = validation.data.stock - otherAvailable + reserved;
          if (targetPrimaryOnHand < reserved) throw new Error("BELOW_RESERVED");
          await tx.inventoryLevel.upsert({
            where: { productId_warehouseId: { productId, warehouseId: primaryWarehouse.id } },
            create: { productId, warehouseId: primaryWarehouse.id, onHand: targetPrimaryOnHand },
            update: { onHand: targetPrimaryOnHand, version: { increment: 1 } },
          });
        }
        const change = validation.data.stock - existing.stock;
        if (change !== 0) {
          const user = res.locals.authUser as { userId?: string } | undefined;
          await tx.inventoryMovement.create({
            data: {
              productId, actorId: user?.userId,
              type: change > 0 ? "RESTOCK" : "ADJUSTMENT",
              quantity: change, beforeStock: existing.stock,
              afterStock: validation.data.stock, reason: "Admin stock adjustment",
            },
          });
        }
        return updated;
      });

      res.status(200).json({
        success: true,
        message: "Product stock updated successfully.",
        product,
      });

    } catch (error) {
      if (error instanceof Error && error.message === "BELOW_RESERVED") {
        res.status(409).json({ success: false, message: "Stock cannot be set below reserved units." });
        return;
      }
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2025"
      ) {
        res.status(404).json({
          success: false,
          message: "Product not found.",
        });
        return;
      }

      if (error instanceof Error && error.message === "PRODUCT_NOT_FOUND") {
        res.status(404).json({ success: false, message: "Product not found." });
        return;
      }

      console.error("Update stock error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update product stock.",
      });
    }
  }
);

// ==========================================
// EXPORT ROUTER
// ==========================================

export default router;