-- AlterTable
ALTER TABLE "public"."skus" ADD COLUMN     "volume_per_base_unit" DECIMAL(18,6),
ADD COLUMN     "weight_per_base_unit" DECIMAL(18,6);

-- CreateTable
CREATE TABLE "public"."movement_tasks" (
    "id" BIGSERIAL NOT NULL,
    "task_no" VARCHAR(100) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "warehouse_id" BIGINT NOT NULL,
    "receipt_id" BIGINT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'REQUESTED',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "movement_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."movement_task_lines" (
    "id" BIGSERIAL NOT NULL,
    "task_id" BIGINT NOT NULL,
    "sku_id" BIGINT NOT NULL,
    "lot_id" BIGINT,
    "uom_id" BIGINT,
    "from_location_id" BIGINT NOT NULL,
    "to_location_id" BIGINT NOT NULL,
    "requested_quantity" DECIMAL(18,4) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "movement_task_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_orders" (
    "id" BIGSERIAL NOT NULL,
    "order_no" VARCHAR(100) NOT NULL,
    "warehouse_id" BIGINT NOT NULL,
    "parent_order_id" BIGINT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "customer_name" VARCHAR(200) NOT NULL,
    "customer_phone" VARCHAR(50),
    "shipping_address" TEXT NOT NULL,
    "delivery_date" TIMESTAMPTZ(6),
    "carrier_name" VARCHAR(200),
    "tracking_number" VARCHAR(100),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "outbound_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_order_lines" (
    "id" BIGSERIAL NOT NULL,
    "order_id" BIGINT NOT NULL,
    "sku_id" BIGINT NOT NULL,
    "uom_id" BIGINT,
    "requested_quantity" DECIMAL(18,4) NOT NULL,
    "base_quantity" DECIMAL(18,4) NOT NULL,
    "target_quantity" DECIMAL(18,4) NOT NULL,
    "cancelled_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(18,4) NOT NULL DEFAULT 0,

    CONSTRAINT "outbound_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_allocations" (
    "id" BIGSERIAL NOT NULL,
    "line_id" BIGINT NOT NULL,
    "inventory_id" BIGINT NOT NULL,
    "staging_reservation_id" BIGINT,
    "reservation_id" BIGINT,
    "staging_inventory_id" BIGINT,
    "quantity" DECIMAL(18,4) NOT NULL,
    "picked_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "packed_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "shipped_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PLANNED',

    CONSTRAINT "outbound_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."pick_tasks" (
    "id" BIGSERIAL NOT NULL,
    "task_no" VARCHAR(100) NOT NULL,
    "order_id" BIGINT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'REQUESTED',
    "assigned_to" BIGINT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "pick_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."pick_task_lines" (
    "id" BIGSERIAL NOT NULL,
    "task_id" BIGINT NOT NULL,
    "allocation_id" BIGINT NOT NULL,
    "sequence" INTEGER NOT NULL,

    CONSTRAINT "pick_task_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."pick_confirmations" (
    "request_key" VARCHAR(100) NOT NULL,
    "task_id" BIGINT NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,

    CONSTRAINT "pick_confirmations_pkey" PRIMARY KEY ("request_key")
);

-- CreateTable
CREATE TABLE "public"."outbound_packages" (
    "id" BIGSERIAL NOT NULL,
    "package_no" VARCHAR(100) NOT NULL,
    "order_id" BIGINT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "weight" DECIMAL(18,4),
    "label" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "outbound_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_package_lines" (
    "id" BIGSERIAL NOT NULL,
    "package_id" BIGINT NOT NULL,
    "allocation_id" BIGINT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "outbound_package_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_shortage_actions" (
    "id" BIGSERIAL NOT NULL,
    "line_id" BIGINT NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,

    CONSTRAINT "outbound_shortage_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."outbound_weights" (
    "id" BIGSERIAL NOT NULL,
    "line_id" BIGINT NOT NULL,
    "uom_id" BIGINT NOT NULL,
    "theoretical_quantity" DECIMAL(18,4) NOT NULL,
    "actual_weight" DECIMAL(18,4) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,

    CONSTRAINT "outbound_weights_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movement_tasks_task_no_key" ON "public"."movement_tasks"("task_no");

-- CreateIndex
CREATE INDEX "movement_tasks_warehouse_id_kind_status_created_at_idx" ON "public"."movement_tasks"("warehouse_id", "kind", "status", "created_at");

-- CreateIndex
CREATE INDEX "movement_task_lines_task_id_idx" ON "public"."movement_task_lines"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_orders_order_no_key" ON "public"."outbound_orders"("order_no");

-- CreateIndex
CREATE INDEX "outbound_orders_warehouse_id_status_created_at_idx" ON "public"."outbound_orders"("warehouse_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "outbound_order_lines_order_id_idx" ON "public"."outbound_order_lines"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_allocations_staging_reservation_id_key" ON "public"."outbound_allocations"("staging_reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_allocations_reservation_id_key" ON "public"."outbound_allocations"("reservation_id");

-- CreateIndex
CREATE INDEX "outbound_allocations_line_id_idx" ON "public"."outbound_allocations"("line_id");

-- CreateIndex
CREATE UNIQUE INDEX "pick_tasks_task_no_key" ON "public"."pick_tasks"("task_no");

-- CreateIndex
CREATE UNIQUE INDEX "pick_tasks_order_id_key" ON "public"."pick_tasks"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "pick_task_lines_allocation_id_key" ON "public"."pick_task_lines"("allocation_id");

-- CreateIndex
CREATE INDEX "pick_task_lines_task_id_idx" ON "public"."pick_task_lines"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_packages_package_no_key" ON "public"."outbound_packages"("package_no");

-- CreateIndex
CREATE INDEX "outbound_packages_order_id_idx" ON "public"."outbound_packages"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_package_lines_package_id_allocation_id_key" ON "public"."outbound_package_lines"("package_id", "allocation_id");

-- AddForeignKey
ALTER TABLE "public"."movement_tasks" ADD CONSTRAINT "movement_tasks_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_tasks" ADD CONSTRAINT "movement_tasks_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."movement_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_sku_id_fkey" FOREIGN KEY ("sku_id") REFERENCES "public"."skus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "public"."uoms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_from_location_id_fkey" FOREIGN KEY ("from_location_id") REFERENCES "public"."locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."movement_task_lines" ADD CONSTRAINT "movement_task_lines_to_location_id_fkey" FOREIGN KEY ("to_location_id") REFERENCES "public"."locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_orders" ADD CONSTRAINT "outbound_orders_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_orders" ADD CONSTRAINT "outbound_orders_parent_order_id_fkey" FOREIGN KEY ("parent_order_id") REFERENCES "public"."outbound_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_order_lines" ADD CONSTRAINT "outbound_order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."outbound_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_order_lines" ADD CONSTRAINT "outbound_order_lines_sku_id_fkey" FOREIGN KEY ("sku_id") REFERENCES "public"."skus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_order_lines" ADD CONSTRAINT "outbound_order_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "public"."uoms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_allocations" ADD CONSTRAINT "outbound_allocations_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "public"."outbound_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_allocations" ADD CONSTRAINT "outbound_allocations_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_allocations" ADD CONSTRAINT "outbound_allocations_staging_inventory_id_fkey" FOREIGN KEY ("staging_inventory_id") REFERENCES "public"."inventory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_allocations" ADD CONSTRAINT "outbound_allocations_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "public"."inventory_reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_allocations" ADD CONSTRAINT "outbound_allocations_staging_reservation_id_fkey" FOREIGN KEY ("staging_reservation_id") REFERENCES "public"."inventory_reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."pick_tasks" ADD CONSTRAINT "pick_tasks_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."outbound_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."pick_tasks" ADD CONSTRAINT "pick_tasks_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."pick_task_lines" ADD CONSTRAINT "pick_task_lines_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."pick_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."pick_task_lines" ADD CONSTRAINT "pick_task_lines_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "public"."outbound_allocations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."pick_confirmations" ADD CONSTRAINT "pick_confirmations_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."pick_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_packages" ADD CONSTRAINT "outbound_packages_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."outbound_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_package_lines" ADD CONSTRAINT "outbound_package_lines_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "public"."outbound_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_package_lines" ADD CONSTRAINT "outbound_package_lines_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "public"."outbound_allocations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_shortage_actions" ADD CONSTRAINT "outbound_shortage_actions_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "public"."outbound_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_weights" ADD CONSTRAINT "outbound_weights_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "public"."outbound_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."outbound_weights" ADD CONSTRAINT "outbound_weights_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "public"."uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE movement_tasks ADD CONSTRAINT movement_task_kind CHECK (kind IN ('PUTAWAY','TRANSFER'));
ALTER TABLE movement_tasks ADD CONSTRAINT movement_task_status CHECK (status IN ('REQUESTED','IN_PROGRESS','CONFIRMED','CANCELLED'));
ALTER TABLE movement_task_lines ADD CONSTRAINT movement_line_positive CHECK (quantity > 0 AND requested_quantity > 0 AND from_location_id <> to_location_id);
ALTER TABLE outbound_orders ADD CONSTRAINT outbound_order_status CHECK (status IN ('DRAFT','ALLOCATED','SHORTAGE','RESERVED','PICKING','STAGED','PACKING','PACKED','SHIPPED','CANCELLED'));
ALTER TABLE outbound_order_lines ADD CONSTRAINT outbound_line_quantities CHECK (requested_quantity > 0 AND base_quantity > 0 AND target_quantity >= 0 AND cancelled_quantity >= 0 AND unit_price >= 0);
ALTER TABLE outbound_allocations ADD CONSTRAINT allocation_quantities CHECK (quantity > 0 AND picked_quantity >= 0 AND packed_quantity >= 0 AND shipped_quantity >= 0 AND shipped_quantity <= packed_quantity AND packed_quantity <= picked_quantity AND picked_quantity <= quantity);
ALTER TABLE pick_tasks ADD CONSTRAINT pick_task_status CHECK (status IN ('REQUESTED','IN_PROGRESS','COMPLETED','CANCELLED'));
ALTER TABLE outbound_packages ADD CONSTRAINT outbound_package_status CHECK (status IN ('DRAFT','PACKED','SHIPPED','CANCELLED'));
ALTER TABLE outbound_package_lines ADD CONSTRAINT package_quantity_positive CHECK (quantity > 0);
ALTER TABLE outbound_weights ADD CONSTRAINT catch_weight_positive CHECK (theoretical_quantity > 0 AND actual_weight > 0);
ALTER TABLE skus ADD CONSTRAINT sku_dimensions_positive CHECK ((weight_per_base_unit IS NULL OR weight_per_base_unit > 0) AND (volume_per_base_unit IS NULL OR volume_per_base_unit > 0));
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['movement_tasks','outbound_orders','pick_tasks','outbound_packages'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION wms_audit_row()', table_name || '_wms_audit', table_name);
  END LOOP;
END $$;

ALTER TABLE "movement_tasks" ADD CONSTRAINT "movement_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movement_tasks" ADD CONSTRAINT "movement_tasks_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_orders" ADD CONSTRAINT "outbound_orders_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_orders" ADD CONSTRAINT "outbound_orders_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pick_tasks" ADD CONSTRAINT "pick_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pick_tasks" ADD CONSTRAINT "pick_tasks_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_packages" ADD CONSTRAINT "outbound_packages_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_packages" ADD CONSTRAINT "outbound_packages_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pick_confirmations" ADD CONSTRAINT "pick_confirmations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_shortage_actions" ADD CONSTRAINT "outbound_shortage_actions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbound_weights" ADD CONSTRAINT "outbound_weights_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE outbound_allocations ADD CONSTRAINT allocation_status CHECK (status IN ('PLANNED','RESERVED','PICKED','PACKED','SHIPPED','RELEASED'));
ALTER TABLE outbound_shortage_actions ADD CONSTRAINT shortage_action_valid CHECK (quantity > 0 AND action IN ('SHORT_SHIP','SUBSTITUTION','BACKORDER'));
ALTER TABLE pick_task_lines ADD CONSTRAINT pick_sequence_positive CHECK (sequence > 0);
ALTER TABLE outbound_packages ADD CONSTRAINT package_weight_positive CHECK (weight IS NULL OR weight > 0);
