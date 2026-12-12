-- Idempotency keys belong to a customer, not to the entire retailer.
-- Keep NULL keys unrestricted while preventing cross-customer collisions.
DROP INDEX IF EXISTS "Order_idempotencyKey_key";
CREATE UNIQUE INDEX "Order_userId_idempotencyKey_key"
  ON "Order"("userId", "idempotencyKey");
