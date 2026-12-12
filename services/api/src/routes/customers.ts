
import express, {
  type Request,
  type Response,
  type Router as ExpressRouter,
} from "express";

import { prisma } from "../prisma.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

const router: ExpressRouter = express.Router();

router.use(requireAuth, requirePermission("customers:read"));

// GET /api/customers
// List customers with pagination and search.

router.get(
  "/",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(
        100,
        Math.max(1, Number(req.query.limit) || 10)
      );

      const search =
        typeof req.query.search === "string"
          ? req.query.search.trim()
          : "";

      const where = {
        role: "CUSTOMER" as const,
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
                  email: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            }
          : {}),
      };

      const [customers, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          skip: (page - 1) * limit,
          take: limit,
        }),

        prisma.user.count({ where }),
      ]);

      res.status(200).json({
        success: true,
        customers,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      console.error("Customer listing error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to retrieve customers.",
      });
    }
  }
);

// GET /api/customers/:id
// Retrieve one customer's public account information.

router.get(
  "/:id",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const customerId = req.params.id;

      if (typeof customerId !== "string" || !customerId.trim()) {
        res.status(400).json({
          success: false,
          message: "Invalid customer ID.",
        });
        return;
      }

      const customer = await prisma.user.findFirst({
        where: {
          id: customerId,
          role: "CUSTOMER",
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });

      if (!customer) {
        res.status(404).json({
          success: false,
          message: "Customer not found.",
        });
        return;
      }

      res.status(200).json({
        success: true,
        customer,
      });
    } catch (error) {
      console.error("Customer details error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to retrieve customer details.",
      });
    }
  }
);

export default router;
