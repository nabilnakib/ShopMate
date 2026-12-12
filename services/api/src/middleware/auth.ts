import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

// Validate JWT payload
const tokenSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["CUSTOMER", "ADMIN", "CATALOG_MANAGER", "ORDER_MANAGER", "INVENTORY_MANAGER", "SUPPORT_AGENT"]),
});

// ======================================
// AUTHENTICATION MIDDLEWARE
// ======================================

export const requireAuth: RequestHandler = (
  req,
  res,
  next
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const token = authHeader.slice(7);
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      res.status(500).json({
        success: false,
        message: "JWT configuration error.",
      });
      return;
    }

    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
    });

    const validation = tokenSchema.safeParse(decoded);

    if (!validation.success) {
      res.status(401).json({
        success: false,
        message: "Invalid token.",
      });
      return;
    }

    res.locals.authUser = validation.data;

    next();

  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
};

// ======================================
// ADMIN AUTHORIZATION MIDDLEWARE
// ======================================

export const requireAdmin: RequestHandler = (
  _req,
  res,
  next
) => {

  const user = res.locals.authUser as
    | z.infer<typeof tokenSchema>
    | undefined;

  if (!user) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  if (user.role !== "ADMIN") {
    res.status(403).json({
      success: false,
      message: "Access denied. Admin only.",
    });
    return;
  }

  next();
};

export type StaffPermission =
  | "catalog:read" | "catalog:write"
  | "orders:read" | "orders:write"
  | "inventory:read" | "inventory:write"
  | "customers:read" | "support:write"
  | "reports:read" | "content:write"
  | "staff:manage";

const ROLE_PERMISSIONS: Record<string, StaffPermission[]> = {
  ADMIN: ["catalog:read","catalog:write","orders:read","orders:write","inventory:read","inventory:write","customers:read","support:write","reports:read","content:write","staff:manage"],
  CATALOG_MANAGER: ["catalog:read","catalog:write"],
  ORDER_MANAGER: ["orders:read","orders:write","customers:read"],
  INVENTORY_MANAGER: ["inventory:read","inventory:write","catalog:read"],
  SUPPORT_AGENT: ["orders:read","customers:read","support:write"],
};

export function hasPermission(role: string, permission: StaffPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function requirePermission(permission: StaffPermission): RequestHandler {
  return (req, res, next) => {
    const user = res.locals.authUser as z.infer<typeof tokenSchema> | undefined;
    if (!user) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }
    if (user.role === "CUSTOMER" || !hasPermission(user.role, permission)) {
      res.status(403).json({ success: false, message: "You do not have permission to perform this action." });
      return;
    }
    next();
  };
}
