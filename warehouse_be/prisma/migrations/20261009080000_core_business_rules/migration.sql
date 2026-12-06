-- Additive changes; existing balances are retained unchanged.
ALTER TABLE opening_stock_batches ADD COLUMN content_fingerprint VARCHAR(64);
CREATE UNIQUE INDEX opening_stock_batches_warehouse_id_content_fingerprint_key ON opening_stock_batches(warehouse_id, content_fingerprint);
ALTER TABLE outbound_order_lines ADD COLUMN actual_quantity DECIMAL(18,4);
ALTER TABLE outbound_order_lines ADD CONSTRAINT actual_quantity_positive CHECK (actual_quantity IS NULL OR actual_quantity > 0);
ALTER TABLE outbound_shortage_actions ADD COLUMN request_key VARCHAR(100), ADD COLUMN fingerprint VARCHAR(64);
CREATE UNIQUE INDEX outbound_shortage_actions_request_key_key ON outbound_shortage_actions(request_key);
ALTER TABLE inventory ADD COLUMN is_blocked BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE stock_adjustment_requests (
 id BIGSERIAL PRIMARY KEY, inventory_id BIGINT NOT NULL REFERENCES inventory(id) ON UPDATE CASCADE,
 system_quantity DECIMAL(18,4) NOT NULL, system_version INTEGER NOT NULL,
 counted_quantity DECIMAL(18,4) NOT NULL CHECK(counted_quantity >= 0), reason VARCHAR(2000) NOT NULL CHECK(length(trim(reason)) > 0),
 status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
 created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, created_by BIGINT NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
 updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_by BIGINT NOT NULL REFERENCES users(id) ON UPDATE CASCADE
);
CREATE INDEX stock_adjustment_requests_inventory_id_status_idx ON stock_adjustment_requests(inventory_id,status);
CREATE UNIQUE INDEX stock_adjustment_requests_one_pending ON stock_adjustment_requests(inventory_id) WHERE status='PENDING';
CREATE TRIGGER stock_adjustment_requests_actor_audit BEFORE INSERT OR UPDATE ON stock_adjustment_requests FOR EACH ROW EXECUTE FUNCTION public.auth_actor_audit();
DO $$
DECLARE actor_id bigint;
BEGIN
 SELECT id INTO actor_id FROM users WHERE upper(username)='SYSTEM' LIMIT 1;
 IF actor_id IS NULL THEN RAISE EXCEPTION 'SYSTEM audit actor is required'; END IF;
 PERFORM set_config('app.actor_user_id', actor_id::text, true);
 INSERT INTO permissions(code,module,action,description,created_by,updated_by) VALUES
 ('STOCK.READ','STOCK','READ','Read counts and stock adjustment requests',actor_id,actor_id),
 ('STOCK.APPROVE','STOCK','APPROVE','Review stock adjustments by another user',actor_id,actor_id)
 ON CONFLICT(code) DO UPDATE SET description=EXCLUDED.description,is_active=true,updated_by=actor_id;
 INSERT INTO role_permissions(role_id,permission_id,created_by,updated_by)
 SELECT DISTINCT rp.role_id,p.id,actor_id,actor_id FROM role_permissions rp JOIN permissions old ON old.id=rp.permission_id CROSS JOIN permissions p WHERE old.code='STOCK.ADJUST' AND p.code='STOCK.READ' ON CONFLICT(role_id,permission_id) DO NOTHING;
 INSERT INTO role_permissions(role_id,permission_id,created_by,updated_by)
 SELECT r.id,p.id,actor_id,actor_id FROM roles r CROSS JOIN permissions p WHERE r.code IN ('ADMIN','WH_MANAGER') AND p.code IN ('STOCK.READ','STOCK.APPROVE') ON CONFLICT(role_id,permission_id) DO NOTHING;
END $$;
