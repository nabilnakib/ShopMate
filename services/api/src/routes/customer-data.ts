import express, { type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router: import("express").Router = express.Router();
const userId = (res: Response) => (res.locals.authUser as { userId: string }).userId;
const addressSchema = z.object({
  label: z.string().trim().max(40).default("Home"),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  addressLine1: z.string().trim().min(4).max(200),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional().nullable(),
  postalCode: z.string().trim().min(2).max(20),
  country: z.string().trim().min(2).max(80).default("Bangladesh"),
  isDefault: z.boolean().default(false),
});

router.use(requireAuth);

// Wishlist: customer can only access their own list.
router.get("/wishlist", async (_req, res) => {
  const list = await prisma.wishlist.upsert({
    where: { userId: userId(res) }, create: { userId: userId(res) },
    update: {}, include: { items: { include: { product: true }, orderBy: { createdAt: "desc" } } },
  });
  res.json({ success: true, data: list });
});
router.post("/wishlist/:productId", async (req, res) => {
  const product = await prisma.product.findUnique({ where: { id: req.params.productId }, select: { id: true } });
  if (!product) { res.status(404).json({ success: false, message: "Product not found." }); return; }
  const list = await prisma.wishlist.upsert({ where: { userId: userId(res) }, create: { userId: userId(res) }, update: {} });
  const item = await prisma.wishlistItem.upsert({
    where: { wishlistId_productId: { wishlistId: list.id, productId: product.id } },
    create: { wishlistId: list.id, productId: product.id }, update: {},
  });
  res.status(201).json({ success: true, data: item });
});
router.delete("/wishlist/:productId", async (req, res) => {
  const list = await prisma.wishlist.findUnique({ where: { userId: userId(res) } });
  if (!list) { res.status(404).json({ success: false, message: "Wishlist not found." }); return; }
  await prisma.wishlistItem.deleteMany({ where: { wishlistId: list.id, productId: req.params.productId } });
  res.json({ success: true });
});

// Address book: all reads/writes are scoped to the signed-in user.
router.get("/addresses", async (_req, res) => {
  res.json({ success: true, data: await prisma.address.findMany({ where: { userId: userId(res) }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }) });
});
router.post("/addresses", async (req, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const address = await prisma.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId: userId(res) } });
    if (parsed.data.isDefault) await tx.address.updateMany({ where: { userId: userId(res) }, data: { isDefault: false } });
    return tx.address.create({ data: { ...parsed.data, isDefault: parsed.data.isDefault || count === 0, userId: userId(res) } });
  });
  res.status(201).json({ success: true, data: address });
});
router.patch("/addresses/:id", async (req, res) => {
  const parsed = addressSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const existing = await prisma.address.findFirst({ where: { id: req.params.id, userId: userId(res) } });
  if (!existing) { res.status(404).json({ success: false, message: "Address not found." }); return; }
  const updated = await prisma.$transaction(async (tx) => {
    if (parsed.data.isDefault) await tx.address.updateMany({ where: { userId: userId(res), NOT: { id: existing.id } }, data: { isDefault: false } });
    return tx.address.update({ where: { id: existing.id }, data: parsed.data });
  });
  res.json({ success: true, data: updated });
});
router.delete("/addresses/:id", async (req, res) => {
  const existing = await prisma.address.findFirst({ where: { id: req.params.id, userId: userId(res) } });
  if (!existing) { res.status(404).json({ success: false, message: "Address not found." }); return; }
  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: existing.id } });
    if (existing.isDefault) {
      const next = await tx.address.findFirst({ where: { userId: userId(res) }, orderBy: { createdAt: "asc" } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
  res.json({ success: true });
});

export default router;
