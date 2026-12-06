-- Preserve cancelled drafts and their lines without changing inventory.
ALTER TABLE "public"."receipts"
  DROP CONSTRAINT "receipts_status_valid",
  ADD CONSTRAINT "receipts_status_valid"
  CHECK ("status" IN ('DRAFT', 'CONFIRMED', 'CANCELLED'));
