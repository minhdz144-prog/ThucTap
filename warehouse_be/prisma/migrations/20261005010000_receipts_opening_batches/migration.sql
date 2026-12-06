CREATE TABLE "public"."opening_stock_batches" (
    "batch_code" VARCHAR(100) NOT NULL,
    "warehouse_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    CONSTRAINT "opening_stock_batches_pkey" PRIMARY KEY ("batch_code")
);

CREATE TABLE "public"."receipts" (
    "id" BIGSERIAL NOT NULL,
    "receipt_no" VARCHAR(100) NOT NULL,
    "supplier_id" BIGINT NOT NULL,
    "warehouse_id" BIGINT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "receipts_status_valid" CHECK ("status" IN ('DRAFT', 'CONFIRMED'))
);

CREATE TABLE "public"."receipt_lines" (
    "id" BIGSERIAL NOT NULL,
    "receipt_id" BIGINT NOT NULL,
    "sku_id" BIGINT NOT NULL,
    "uom_id" BIGINT NOT NULL,
    "expected_quantity" DECIMAL(18,4) NOT NULL,
    "received_quantity" DECIMAL(18,4),
    "lot_no" VARCHAR(100),
    "manufactured_at" DATE,
    "expiry_date" DATE,
    "location_id" BIGINT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,
    CONSTRAINT "receipt_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "receipt_lines_quantities_valid" CHECK ("expected_quantity" > 0 AND ("received_quantity" IS NULL OR "received_quantity" > 0)),
    CONSTRAINT "receipt_lines_dates_valid" CHECK ("expiry_date" IS NULL OR "manufactured_at" IS NULL OR "expiry_date" >= "manufactured_at")
);

CREATE UNIQUE INDEX "receipts_receipt_no_key" ON "public"."receipts"("receipt_no");
CREATE INDEX "receipts_warehouse_id_status_created_at_idx" ON "public"."receipts"("warehouse_id", "status", "created_at");
CREATE INDEX "receipt_lines_receipt_id_idx" ON "public"."receipt_lines"("receipt_id");

ALTER TABLE "public"."opening_stock_batches" ADD CONSTRAINT "opening_stock_batches_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."opening_stock_batches" ADD CONSTRAINT "opening_stock_batches_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipts" ADD CONSTRAINT "receipts_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipts" ADD CONSTRAINT "receipts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipts" ADD CONSTRAINT "receipts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipts" ADD CONSTRAINT "receipts_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_sku_id_fkey" FOREIGN KEY ("sku_id") REFERENCES "public"."skus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "public"."uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."receipt_lines" ADD CONSTRAINT "receipt_lines_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER receipts_wms_audit BEFORE INSERT OR UPDATE ON public.receipts
FOR EACH ROW EXECUTE FUNCTION public.wms_audit_row();
CREATE TRIGGER receipt_lines_wms_audit BEFORE INSERT OR UPDATE ON public.receipt_lines
FOR EACH ROW EXECUTE FUNCTION public.wms_audit_row();

CREATE OR REPLACE FUNCTION public.wms_opening_batch_insert() RETURNS trigger AS $$
DECLARE actor_id bigint;
BEGIN
  actor_id := NULLIF(current_setting('app.actor_user_id', true), '')::bigint;
  IF actor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = actor_id) THEN
    RAISE EXCEPTION 'valid app.actor_user_id is required';
  END IF;
  NEW.created_at := CURRENT_TIMESTAMP;
  NEW.created_by := actor_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER opening_stock_batches_insert BEFORE INSERT ON public.opening_stock_batches
FOR EACH ROW EXECUTE FUNCTION public.wms_opening_batch_insert();
CREATE TRIGGER opening_stock_batches_immutable BEFORE UPDATE OR DELETE ON public.opening_stock_batches
FOR EACH ROW EXECUTE FUNCTION public.wms_ledger_immutable();
