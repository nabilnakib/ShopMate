import express, { type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

const router: import("express").Router = express.Router();
const actorId = (res: Response) => (res.locals.authUser as { userId: string }).userId;
const pageSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  body: z.string().min(1),
  metaTitle: z.string().max(180).optional().nullable(),
  metaDescription: z.string().max(320).optional().nullable(),
  published: z.boolean().optional(),
});
const bannerSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().max(300).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  linkUrl: z.string().url().optional().nullable(),
  position: z.string().max(40).default("HOME"),
  active: z.boolean().default(false),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});
const faqSchema = z.object({
  question: z.string().trim().min(5).max(500),
  answer: z.string().trim().min(1),
  category: z.string().max(80).default("General"),
  sortOrder: z.number().int().default(0),
  published: z.boolean().default(false),
});

// Public storefront content
router.get("/pages/:slug", async (req: Request, res: Response) => {
  const page = await prisma.cmsPage.findFirst({ where: { slug: String(req.params.slug), published: true } });
  if (!page) { res.status(404).json({ success: false, message: "Page not found." }); return; }
  res.json({ success: true, data: page });
});
router.get("/pages", async (_req, res) => {
  const pages = await prisma.cmsPage.findMany({ where: { published: true }, select: { title: true, slug: true, metaDescription: true } });
  res.json({ success: true, data: pages });
});
router.get("/banners", async (req, res) => {
  const now = new Date();
  const banners = await prisma.banner.findMany({ where: {
    active: true, position: typeof req.query.position === "string" ? req.query.position : "HOME",
    AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
  }, orderBy: { createdAt: "desc" } });
  res.json({ success: true, data: banners });
});
router.get("/faqs", async (_req, res) => {
  const faqs = await prisma.faq.findMany({ where: { published: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  res.json({ success: true, data: faqs });
});

// Admin content management. Each write creates an audit event.
router.get("/admin/pages", requireAuth, requirePermission("content:write"), async (_req, res) => {
  res.json({ success: true, data: await prisma.cmsPage.findMany({ orderBy: { updatedAt: "desc" } }) });
});
router.post("/admin/pages", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = pageSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const page = await prisma.cmsPage.create({ data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "CREATE", entityType: "CmsPage", entityId: page.id, afterData: JSON.parse(JSON.stringify(page)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.status(201).json({ success: true, data: page });
});
router.patch("/admin/pages/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = pageSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const before = await prisma.cmsPage.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "Page not found." }); return; }
  const page = await prisma.cmsPage.update({ where: { id: before.id }, data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "UPDATE", entityType: "CmsPage", entityId: page.id, beforeData: JSON.parse(JSON.stringify(before)), afterData: JSON.parse(JSON.stringify(page)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true, data: page });
});
router.delete("/admin/pages/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const before = await prisma.cmsPage.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "Page not found." }); return; }
  await prisma.cmsPage.delete({ where: { id: before.id } });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "DELETE", entityType: "CmsPage", entityId: before.id, beforeData: JSON.parse(JSON.stringify(before)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true });
});

router.get("/admin/banners", requireAuth, requirePermission("content:write"), async (_req, res) => res.json({ success: true, data: await prisma.banner.findMany({ orderBy: { updatedAt: "desc" } }) }));
router.post("/admin/banners", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = bannerSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const banner = await prisma.banner.create({ data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "CREATE", entityType: "Banner", entityId: banner.id, afterData: JSON.parse(JSON.stringify(banner)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.status(201).json({ success: true, data: banner });
});
router.patch("/admin/banners/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = bannerSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const before = await prisma.banner.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "Banner not found." }); return; }
  const banner = await prisma.banner.update({ where: { id: before.id }, data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "UPDATE", entityType: "Banner", entityId: banner.id, beforeData: JSON.parse(JSON.stringify(before)), afterData: JSON.parse(JSON.stringify(banner)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true, data: banner });
});
router.delete("/admin/banners/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const before = await prisma.banner.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "Banner not found." }); return; }
  await prisma.banner.delete({ where: { id: before.id } });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "DELETE", entityType: "Banner", entityId: before.id, beforeData: JSON.parse(JSON.stringify(before)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true });
});

router.get("/admin/faqs", requireAuth, requirePermission("content:write"), async (_req, res) => res.json({ success: true, data: await prisma.faq.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }) }));
router.post("/admin/faqs", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = faqSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const faq = await prisma.faq.create({ data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "CREATE", entityType: "Faq", entityId: faq.id, afterData: JSON.parse(JSON.stringify(faq)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.status(201).json({ success: true, data: faq });
});
router.patch("/admin/faqs/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const parsed = faqSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, errors: parsed.error.flatten() }); return; }
  const before = await prisma.faq.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "FAQ not found." }); return; }
  const faq = await prisma.faq.update({ where: { id: before.id }, data: parsed.data });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "UPDATE", entityType: "Faq", entityId: faq.id, beforeData: JSON.parse(JSON.stringify(before)), afterData: JSON.parse(JSON.stringify(faq)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true, data: faq });
});
router.delete("/admin/faqs/:id", requireAuth, requirePermission("content:write"), async (req, res) => {
  const before = await prisma.faq.findUnique({ where: { id: String(req.params.id) } });
  if (!before) { res.status(404).json({ success: false, message: "FAQ not found." }); return; }
  await prisma.faq.delete({ where: { id: before.id } });
  await prisma.auditLog.create({ data: { actorId: actorId(res), action: "DELETE", entityType: "Faq", entityId: before.id, beforeData: JSON.parse(JSON.stringify(before)), ipAddress: req.ip, userAgent: req.get("user-agent") } });
  res.json({ success: true });
});

router.get("/admin/audit-logs", requireAuth, requirePermission("content:write"), async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const logs = await prisma.auditLog.findMany({ take: limit, orderBy: { createdAt: "desc" }, include: { actor: { select: { id: true, name: true, email: true } } } });
  res.json({ success: true, data: logs });
});

export default router;
