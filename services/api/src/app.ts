import "dotenv/config";
import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
  type ErrorRequestHandler,
} from "express";
import customersRouter from "./routes/customers.js";
import operationsRouter from "./routes/operations.js";
import aiRouter from "./routes/ai.js";
import contentRouter from "./routes/content.js";
import customerDataRouter from "./routes/customer-data.js";
import logisticsRouter from "./routes/logistics.js";
import staffRouter from "./routes/staff.js";
import { prisma } from "./prisma.js";
import cors from "cors";
import helmet from "helmet";

// ==========================================
// ROUTE IMPORTS
// ==========================================

import healthRoutes from "./routes/health.js";
import authRoutes from "./routes/auth.js";
import productsRoutes from "./routes/products.js";
import profileRoutes from "./routes/profile.js";
import cartRoutes from "./routes/cart.js";
import ordersRoutes from "./routes/orders.js";

// ==========================================
// CREATE EXPRESS APPLICATION
// ==========================================

const app: Express = express();

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

// ==========================================
// CORS CONFIGURATION
// ==========================================

const configuredOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Never reflect arbitrary origins when credentials are enabled. Local origins
// are allowed only outside production; deployed origins must be configured.
const allowedOrigins = new Set(configuredOrigins);
if (process.env.NODE_ENV !== "production") {
  for (const origin of [
    "http://localhost:3000",
    "http://localhost:4321",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:4321",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
  ]) {
    allowedOrigins.add(origin);
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS policy."));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "Idempotency-Key"],
  }),
);

// ==========================================
// BODY PARSING
// ==========================================

app.use(
  express.json({
    limit: "1mb",
  }),
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  }),
);

// ==========================================
// REQUEST LOGGER
// ==========================================

app.use(
  (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {

    const startTime = Date.now();

    res.on("finish", () => {

      const duration =
        Date.now() - startTime;

      console.log(
        `${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`,
      );

    });

    next();

  },
);

// ==========================================
// ROOT ROUTE
// ==========================================

app.get(
  "/",
  (
    _req: Request,
    res: Response,
  ) => {

    res.status(200).json({

      success: true,

      message: "Welcome to ShopMate API",

      version: "1.0.0",

      documentation: "/api/health",

    });

  },
);

// ==========================================
// HEALTH CHECK ROUTE
// ==========================================

app.use(
  "/api/health",
  healthRoutes,
);

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

app.use(
  "/api/auth",
  authRoutes,
);

// ==========================================
// PRODUCT ROUTES
// ==========================================

app.use(
  "/api/products",
  productsRoutes,
);

// ==========================================
app.use("/api/customers", customersRouter);
app.use("/api/content", contentRouter);
app.use("/api/customer-data", customerDataRouter);
app.use("/api", operationsRouter);
app.use("/api/ai", aiRouter);
app.use("/api/admin/staff", staffRouter);
app.use("/api", logisticsRouter);

// CUSTOMER PROFILE ROUTES
// ==========================================

app.use(
  "/api/profile",
  profileRoutes,
);

// ==========================================
// SHOPPING CART ROUTES
// ==========================================

app.use(
  "/api/cart",
  cartRoutes,
);

// ==========================================
// ORDER ROUTES
// ==========================================

app.use(
  "/api/orders",
  ordersRoutes,
);

// Liveness and dependency readiness endpoints for deployment health checks.
app.get("/healthz", (_req, res) => res.status(200).json({ success: true, status: "alive" }));
app.get("/readyz", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ success: true, status: "ready", dependencies: { database: "ok" } });
  } catch {
    res.status(503).json({ success: false, status: "not_ready", dependencies: { database: "unavailable" } });
  }
});
app.get("/api/version", (_req, res) => res.json({ success: true, version: process.env.APP_VERSION || "1.0.0" }));

// ==========================================
// 404 HANDLER
// ==========================================

app.use(
  (
    req: Request,
    res: Response,
  ) => {

    res.status(404).json({

      success: false,

      message: "API endpoint not found",

      path: req.originalUrl,

    });

  },
);

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

const globalErrorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {

  console.error(
    "API Error:",
    error,
  );

  // DO NOT SEND A SECOND RESPONSE

  if (res.headersSent) {
    next(error);
    return;
  }

  const message =
    error instanceof Error
      ? error.message
      : "An unexpected server error occurred";

  res.status(500).json({

    success: false,

    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : message,

  });

};

// REGISTER GLOBAL ERROR HANDLER

app.use(globalErrorHandler);

// ==========================================
// EXPORT EXPRESS APPLICATION
// ==========================================

export default app;