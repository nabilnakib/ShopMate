import { Router, type Router as ExpressRouter } from "express";

const router: ExpressRouter = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "ShopMate API is healthy"
  });
});

export default router;