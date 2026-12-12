import { Router, type RequestHandler } from "express";
import { z } from "zod";

import { prisma } from "../prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router: Router = Router();

// ======================================
// VALIDATION SCHEMAS
// ======================================

const addItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive().max(99).default(1),
});

const updateItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

// ======================================
// AUTHENTICATED USER
// ======================================

function getUserId(
  res: Parameters<RequestHandler>[1]
): string | null {
  const user = res.locals.authUser as
    | { userId: string; role: string }
    | undefined;

  return user?.userId ?? null;
}

// ======================================
// GET USER CART
// GET /api/cart
// ======================================

const getCart: RequestHandler = async (_req, res) => {
  try {
    const userId = getUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!cart) {
      res.status(200).json({
        success: true,
        message: "Your cart is empty.",
        data: {
          items: [],
          itemCount: 0,
          subtotal: 0,
        },
      });
      return;
    }

    const items = cart.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.product.name,
      description: item.product.description,
      image: item.product.image,
      category: item.product.category,
      price: item.product.price,
      quantity: item.quantity,
      stock: item.product.stock,
      subtotal: item.product.price * item.quantity,
    }));

    const subtotal = items.reduce(
      (sum: number, item) => sum + item.subtotal,
      0
    );

    const itemCount = items.reduce(
      (sum: number, item) => sum + item.quantity,
      0
    );

    res.status(200).json({
      success: true,
      data: {
        cartId: cart.id,
        items,
        itemCount,
        subtotal,
      },
    });

  } catch (error) {
    console.error("Get cart error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve your cart.",
    });
  }
};

// ======================================
// ADD PRODUCT TO CART
// POST /api/cart/items
// ======================================

const addCartItem: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const validation = addItemSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid product information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const { productId, quantity } = validation.data;

    const result = await prisma.$transaction(async (tx) => {

      // FIND PRODUCT

      const product = await tx.product.findUnique({
        where: {
          id: productId,
        },
      });

      if (!product) {
        throw new Error("PRODUCT_NOT_FOUND");
      }

      // CHECK STOCK

      if (product.stock <= 0) {
        throw new Error("OUT_OF_STOCK");
      }

      // CREATE OR FIND USER CART

      const cart = await tx.cart.upsert({
        where: {
          userId,
        },
        create: {
          userId,
        },
        update: {},
      });

      // CHECK EXISTING CART ITEM

      const existingItem = await tx.cartItem.findUnique({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId,
          },
        },
      });

      const newQuantity =
        (existingItem?.quantity ?? 0) + quantity;

      // VALIDATE QUANTITY

      if (newQuantity > product.stock) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      if (newQuantity > 99) {
        throw new Error("MAXIMUM_QUANTITY");
      }

      // ADD OR UPDATE ITEM

      const item = await tx.cartItem.upsert({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId,
          },
        },

        create: {
          cartId: cart.id,
          productId,
          quantity,
        },

        update: {
          quantity: newQuantity,
        },

        include: {
          product: true,
        },
      });

      return item;
    });

    res.status(201).json({
      success: true,
      message: "Product added to cart successfully.",
      data: result,
    });

  } catch (error) {

    const message =
      error instanceof Error ? error.message : "";

    if (message === "PRODUCT_NOT_FOUND") {
      res.status(404).json({
        success: false,
        message: "Product not found.",
      });
      return;
    }

    if (message === "OUT_OF_STOCK") {
      res.status(400).json({
        success: false,
        message: "Product is out of stock.",
      });
      return;
    }

    if (message === "INSUFFICIENT_STOCK") {
      res.status(400).json({
        success: false,
        message: "Requested quantity exceeds available stock.",
      });
      return;
    }

    if (message === "MAXIMUM_QUANTITY") {
      res.status(400).json({
        success: false,
        message: "Maximum cart quantity is 99.",
      });
      return;
    }

    console.error("Add cart item error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to add product to cart.",
    });
  }
};

// ======================================
// UPDATE CART ITEM
// PATCH /api/cart/items/:id
// ======================================

const updateCartItem: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const itemId = String(req.params.id ?? "");

    const validation = updateItemSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid quantity.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const { quantity } = validation.data;

    const updatedItem = await prisma.$transaction(async (tx) => {

      const item = await tx.cartItem.findFirst({
        where: {
          id: itemId,
          cart: {
            userId,
          },
        },
        include: {
          product: true,
        },
      });

      if (!item) {
        throw new Error("CART_ITEM_NOT_FOUND");
      }

      if (quantity > item.product.stock) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      return tx.cartItem.update({
        where: {
          id: item.id,
        },
        data: {
          quantity,
        },
        include: {
          product: true,
        },
      });
    });

    res.status(200).json({
      success: true,
      message: "Cart quantity updated successfully.",
      data: updatedItem,
    });

  } catch (error) {

    const message =
      error instanceof Error ? error.message : "";

    if (message === "CART_ITEM_NOT_FOUND") {
      res.status(404).json({
        success: false,
        message: "Cart item not found.",
      });
      return;
    }

    if (message === "INSUFFICIENT_STOCK") {
      res.status(400).json({
        success: false,
        message: "Requested quantity exceeds available stock.",
      });
      return;
    }

    console.error("Update cart error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update cart item.",
    });
  }
};

// ======================================
// REMOVE CART ITEM
// DELETE /api/cart/items/:id
// ======================================

const removeCartItem: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const itemId = String(req.params.id ?? "");

    const item = await prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cart: {
          userId,
        },
      },
    });

    if (!item) {
      res.status(404).json({
        success: false,
        message: "Cart item not found.",
      });
      return;
    }

    await prisma.cartItem.delete({
      where: {
        id: item.id,
      },
    });

    res.status(200).json({
      success: true,
      message: "Product removed from cart successfully.",
    });

  } catch (error) {
    console.error("Remove cart item error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to remove product from cart.",
    });
  }
};

// ======================================
// CLEAR ENTIRE CART
// DELETE /api/cart
// ======================================

const clearCart: RequestHandler = async (_req, res) => {
  try {
    const userId = getUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
    });

    if (!cart) {
      res.status(200).json({
        success: true,
        message: "Your cart is already empty.",
      });
      return;
    }

    await prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
      },
    });

    res.status(200).json({
      success: true,
      message: "Your cart has been cleared.",
    });

  } catch (error) {
    console.error("Clear cart error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to clear cart.",
    });
  }
};

// ======================================
// ROUTE REGISTRATION
// ======================================

router.use(requireAuth);

router.get("/", getCart);

router.post("/items", addCartItem);

router.patch("/items/:id", updateCartItem);

router.delete("/items/:id", removeCartItem);

router.delete("/", clearCart);

export default router;