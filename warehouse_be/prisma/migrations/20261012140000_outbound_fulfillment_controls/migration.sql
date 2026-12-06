ALTER TABLE outbound_orders ADD COLUMN picking_due_at TIMESTAMPTZ(6);
ALTER TABLE outbound_order_lines ADD COLUMN minimum_shelf_life_days INTEGER;
ALTER TABLE outbound_order_lines ADD CONSTRAINT outbound_line_shelf_life CHECK (minimum_shelf_life_days IS NULL OR minimum_shelf_life_days BETWEEN 2 AND 365);
ALTER TABLE outbound_orders ADD CONSTRAINT outbound_picking_deadline CHECK (picking_due_at IS NULL OR (delivery_date IS NOT NULL AND picking_due_at <= delivery_date));
CREATE INDEX outbound_orders_picking_due_idx ON outbound_orders(warehouse_id, picking_due_at) WHERE picking_due_at IS NOT NULL;

CREATE TABLE outbound_substitution_agreements (
 id BIGSERIAL PRIMARY KEY,
 order_id BIGINT NOT NULL REFERENCES outbound_orders(id) ON DELETE RESTRICT,
 original_line_id BIGINT NOT NULL REFERENCES outbound_order_lines(id) ON DELETE RESTRICT,
 replacement_line_id BIGINT NOT NULL UNIQUE REFERENCES outbound_order_lines(id) ON DELETE RESTRICT,
 equivalent_factor DECIMAL(18,6) NOT NULL CHECK(equivalent_factor > 0),
 original_base_quantity DECIMAL(18,4) NOT NULL CHECK(original_base_quantity > 0),
 replacement_base_quantity DECIMAL(18,4) NOT NULL CHECK(replacement_base_quantity > 0),
 replacement_unit_price DECIMAL(18,4) NOT NULL CHECK(replacement_unit_price >= 0),
 price_policy VARCHAR(30) NOT NULL CHECK(price_policy='ORIGINAL_EQUIVALENT'),
 customer_confirmation VARCHAR(2000) NOT NULL CHECK(length(trim(customer_confirmation)) > 0),
 substitution_reason VARCHAR(2000) NOT NULL CHECK(length(trim(substitution_reason)) > 0),
 customer_confirmed_at TIMESTAMPTZ(6) NOT NULL,
 created_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 updated_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
 CHECK(original_line_id <> replacement_line_id), CHECK(replacement_base_quantity * equivalent_factor = original_base_quantity)
);
CREATE INDEX outbound_substitution_order_idx ON outbound_substitution_agreements(order_id, created_at);
CREATE FUNCTION wms_substitution_immutable() RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Substitution agreements are immutable'; END $$;
CREATE TRIGGER outbound_substitution_immutable BEFORE UPDATE OR DELETE ON outbound_substitution_agreements FOR EACH ROW EXECUTE FUNCTION wms_substitution_immutable();
CREATE TRIGGER outbound_substitution_no_truncate BEFORE TRUNCATE ON outbound_substitution_agreements FOR EACH STATEMENT EXECUTE FUNCTION wms_substitution_immutable();
CREATE FUNCTION wms_substitution_identity() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM outbound_order_lines a JOIN outbound_order_lines b ON b.id=NEW.replacement_line_id WHERE a.id=NEW.original_line_id AND a.order_id=NEW.order_id AND b.order_id=NEW.order_id AND a.sku_id<>b.sku_id) THEN RAISE EXCEPTION 'Invalid substitution identities'; END IF;
 IF NEW.customer_confirmed_at > NOW() THEN RAISE EXCEPTION 'Customer confirmation is in the future'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER outbound_substitution_identity BEFORE INSERT ON outbound_substitution_agreements FOR EACH ROW EXECUTE FUNCTION wms_substitution_identity();
CREATE TRIGGER outbound_substitution_audit BEFORE INSERT ON outbound_substitution_agreements FOR EACH ROW EXECUTE FUNCTION public.auth_actor_audit();
