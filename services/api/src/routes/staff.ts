import express, { type Router, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router: Router = express.Router();
const staffRole = z.enum(["ADMIN", "CATALOG_MANAGER", "ORDER_MANAGER", "INVENTORY_MANAGER", "SUPPORT_AGENT"]);
const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(12).max(100),
  role: staffRole,
});

router.get("/", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  const staff = await prisma.user.findMany({
    where: { role: { not: "CUSTOMER" } },
    select: { id: true, name: true, email: true, role: true, createdAt: true, updatedAt: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ success: true, staff });
});

router.post("/", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid staff details.", errors: parsed.error.flatten() });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ success: false, message: "An account with this email already exists." });
    return;
  }
  const password = await bcrypt.hash(parsed.data.password, 12);
  const user = await prisma.user.create({
    data: { name: parsed.data.name, email, password, role: parsed.data.role },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
  const actor = res.locals.authUser as { userId: string };
  await prisma.auditLog.create({ data: {
    actorId: actor.userId, action: "STAFF_CREATED", entityType: "User", entityId: user.id,
    afterData: { email: user.email, role: user.role },
  }});
  res.status(201).json({ success: true, staff: user });
});

router.patch("/:id/role", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const parsed = z.object({ role: staffRole }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "A valid staff role is required." });
    return;
  }
  const id = String(req.params.id || "");
  const actor = res.locals.authUser as { userId: string };
  if (id === actor.userId) {
    res.status(409).json({ success: false, message: "You cannot change your own role." });
    return;
  }
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role === "CUSTOMER") {
    res.status(404).json({ success: false, message: "Staff account not found." });
    return;
  }
  if (target.role === "ADMIN" && parsed.data.role !== "ADMIN") {
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    if (adminCount <= 1) {
      res.status(409).json({ success: false, message: "The last administrator cannot be demoted." });
      return;
    }
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.user.update({ where: { id }, data: { role: parsed.data.role } });
    await tx.auditLog.create({ data: {
      actorId: actor.userId, action: "STAFF_ROLE_CHANGED", entityType: "User", entityId: id,
      beforeData: { role: target.role }, afterData: { role: result.role },
    }});
    return result;
  });
  res.json({ success: true, staff: { id: updated.id, name: updated.name, email: updated.email, role: updated.role } });
});

export default router;
