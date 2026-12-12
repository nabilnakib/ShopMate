
import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma.js";

const router: Router = Router();

// Database health check
router.get(
  "/health",
  async (_req: Request, res: Response): Promise<void> => {
    try {
      // Test database connection
      await prisma.$queryRaw`SELECT 1`;

      res.status(200).json({
        success: true,
        database: "connected",
        message: "ShopMate database is responding.",
      });
    } catch (error: unknown) {
      console.error("Database health check failed:", error);

      res.status(503).json({
        success: false,
        database: "disconnected",
        message: "Unable to connect to the database.",
      });
    }
  }
);

export default router;
