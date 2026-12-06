CREATE TABLE "public"."cycle_count_sessions" (
    "id" BIGSERIAL NOT NULL,
    "warehouse_id" BIGINT NOT NULL,
    "location_id" BIGINT NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "cycle_count_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."cycle_count_items" (
    "id" BIGSERIAL NOT NULL,
    "cycle_count_id" BIGINT NOT NULL,
    "inventory_id" BIGINT NOT NULL,
    "location_id" BIGINT NOT NULL,
    "sku_id" BIGINT NOT NULL,
    "lot_id" BIGINT,
    "system_quantity" DECIMAL(18,4) NOT NULL,
    "system_version" INTEGER NOT NULL,
    "counted_quantity" DECIMAL(18,4),
    "variance" DECIMAL(18,4),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "cycle_count_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."cycle_count_location_locks" (
    "id" BIGSERIAL NOT NULL,
    "cycle_count_id" BIGINT NOT NULL,
    "location_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "cycle_count_location_locks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."inventory_adjustments" (
    "id" BIGSERIAL NOT NULL,
    "cycle_count_id" BIGINT NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" BIGINT NOT NULL,

    CONSTRAINT "inventory_adjustments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cycle_count_items_cycle_count_id_inventory_id_key"
    ON "public"."cycle_count_items"("cycle_count_id", "inventory_id");
CREATE INDEX "cycle_count_items_cycle_count_id_idx"
    ON "public"."cycle_count_items"("cycle_count_id");
CREATE UNIQUE INDEX "cycle_count_location_locks_location_id_key"
    ON "public"."cycle_count_location_locks"("location_id");
CREATE INDEX "cycle_count_location_locks_cycle_count_id_idx"
    ON "public"."cycle_count_location_locks"("cycle_count_id");
CREATE UNIQUE INDEX "inventory_adjustments_cycle_count_id_key"
    ON "public"."inventory_adjustments"("cycle_count_id");
CREATE INDEX "inventory_adjustments_status_created_at_idx"
    ON "public"."inventory_adjustments"("status", "created_at");
CREATE INDEX "cycle_count_sessions_warehouse_id_status_created_at_idx"
    ON "public"."cycle_count_sessions"("warehouse_id", "status", "created_at");

ALTER TABLE "public"."cycle_count_sessions"
    ADD CONSTRAINT "cycle_count_sessions_warehouse_id_fkey"
    FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_sessions"
    ADD CONSTRAINT "cycle_count_sessions_location_id_fkey"
    FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_sessions"
    ADD CONSTRAINT "cycle_count_sessions_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_sessions"
    ADD CONSTRAINT "cycle_count_sessions_updated_by_fkey"
    FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_cycle_count_id_fkey"
    FOREIGN KEY ("cycle_count_id") REFERENCES "public"."cycle_count_sessions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_inventory_id_fkey"
    FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_location_id_fkey"
    FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_sku_id_fkey"
    FOREIGN KEY ("sku_id") REFERENCES "public"."skus"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_lot_id_fkey"
    FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_items"
    ADD CONSTRAINT "cycle_count_items_updated_by_fkey"
    FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "public"."cycle_count_location_locks"
    ADD CONSTRAINT "cycle_count_location_locks_cycle_count_id_fkey"
    FOREIGN KEY ("cycle_count_id") REFERENCES "public"."cycle_count_sessions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_location_locks"
    ADD CONSTRAINT "cycle_count_location_locks_location_id_fkey"
    FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_location_locks"
    ADD CONSTRAINT "cycle_count_location_locks_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."cycle_count_location_locks"
    ADD CONSTRAINT "cycle_count_location_locks_updated_by_fkey"
    FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "public"."inventory_adjustments"
    ADD CONSTRAINT "inventory_adjustments_cycle_count_id_fkey"
    FOREIGN KEY ("cycle_count_id") REFERENCES "public"."cycle_count_sessions"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."inventory_adjustments"
    ADD CONSTRAINT "inventory_adjustments_created_by_fkey"
    FOREIGN KEY ("created_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."inventory_adjustments"
    ADD CONSTRAINT "inventory_adjustments_updated_by_fkey"
    FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER "cycle_count_sessions_wms_audit"
    BEFORE INSERT OR UPDATE ON "public"."cycle_count_sessions"
    FOR EACH ROW EXECUTE FUNCTION "public"."wms_audit_row"();
CREATE TRIGGER "cycle_count_items_wms_audit"
    BEFORE INSERT OR UPDATE ON "public"."cycle_count_items"
    FOR EACH ROW EXECUTE FUNCTION "public"."wms_audit_row"();
CREATE TRIGGER "cycle_count_location_locks_wms_audit"
    BEFORE INSERT OR UPDATE ON "public"."cycle_count_location_locks"
    FOR EACH ROW EXECUTE FUNCTION "public"."wms_audit_row"();
CREATE TRIGGER "inventory_adjustments_wms_audit"
    BEFORE INSERT OR UPDATE ON "public"."inventory_adjustments"
    FOR EACH ROW EXECUTE FUNCTION "public"."wms_audit_row"();
