import express, {
  type Request,
  type Response,
  type Router as ExpressRouter,
} from "express";

import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { z } from "zod";

import { prisma } from "../prisma.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

// Explicit Express Router type
const router: ExpressRouter = express.Router();

const registrationLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many registration attempts. Please try again in 15 minutes.",
});
const loginLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts. Please try again in 15 minutes.",
});

// JWT SECRET
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from environment variables.");
}

// VALIDATION SCHEMAS

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1),
});

// ======================================
// REGISTER CUSTOMER
// ======================================

router.post(
  "/register",
  registrationLimit,
  async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    try {
      const validation = registerSchema.safeParse(req.body);

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: "Invalid registration information.",
          errors: validation.error.flatten(),
        });
        return;
      }

      const { name, email, password } = validation.data;

      const existingUser = await prisma.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        res.status(409).json({
          success: false,
          message: "Email already registered.",
        });
        return;
      }

      const hashedPassword = await bcrypt.hash(password, 12);

      const user = await prisma.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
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

      const token = jwt.sign(
        {
          userId: user.id,
          role: user.role,
        },
        JWT_SECRET,
        { expiresIn: (process.env.JWT_EXPIRES_IN ?? "15m") as SignOptions["expiresIn"] }
      );

      res.status(201).json({
        success: true,
        message: "Registration successful.",
        user,
        token,
      });

    } catch (error) {
      console.error("Registration error:", error);

      res.status(500).json({
        success: false,
        message: "Registration failed.",
      });
    }
  }
);

// ======================================
// LOGIN CUSTOMER
// ======================================

router.post(
  "/login",
  loginLimit,
  async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    try {
      const validation = loginSchema.safeParse(req.body);

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: "Invalid login information.",
        });
        return;
      }

      const { email, password } = validation.data;

      const user = await prisma.user.findUnique({
        where: { email },
      });

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
        return;
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.password
      );

      if (!passwordMatches) {
        res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
        return;
      }

      const token = jwt.sign(
        {
          userId: user.id,
          role: user.role,
        },
        JWT_SECRET,
        { expiresIn: (process.env.JWT_EXPIRES_IN ?? "15m") as SignOptions["expiresIn"] }
      );

      const {
        password: _password,
        ...safeUser
      } = user;

      res.status(200).json({
        success: true,
        message: "Login successful.",
        user: safeUser,
        token,
      });

    } catch (error) {
      console.error("Login error:", error);

      res.status(500).json({
        success: false,
        message: "Login failed.",
      });
    }
  }
);

export default router;