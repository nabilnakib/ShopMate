import express, {
  type Router as ExpressRouter,
  type Request,
  type Response,
} from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router: ExpressRouter = express.Router();

function getAuthenticatedUserId(res: Response): string | null {
  const authUser = res.locals.authUser as
    | { userId?: unknown }
    | undefined;

  if (
    !authUser ||
    typeof authUser.userId !== "string" ||
    authUser.userId.trim().length === 0
  ) {
    return null;
  }

  return authUser.userId;
}

// GET /api/profile
// Get the currently authenticated customer's profile.
router.get(
  "/",
  requireAuth,
  async (_req: Request, res: Response): Promise<void> => {
    const userId = getAuthenticatedUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  }
);

// Validation schema for updating a profile.
const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().max(255).optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.email !== undefined,
    {
      message: "Provide at least one field to update.",
    }
  );

// PATCH /api/profile
// Update the currently authenticated customer's profile.
router.patch(
  "/",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const userId = getAuthenticatedUserId(res);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid profile information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    try {
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: validation.data,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      res.status(200).json({
        success: true,
        message: "Profile updated successfully.",
        data: updatedUser,
      });
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        res.status(409).json({
          success: false,
          message: "This email address is already in use.",
        });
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
          message: "User not found.",
        });
        return;
      }

      throw error;
    }
  }
);

export default router;