ALTER TABLE locations ADD COLUMN can_putaway boolean NOT NULL DEFAULT true, ADD COLUMN can_store boolean NOT NULL DEFAULT true;
ALTER TABLE outbound_orders ADD COLUMN minimum_shelf_life_days integer NOT NULL DEFAULT 2 CHECK (minimum_shelf_life_days BETWEEN 2 AND 365);
ALTER TABLE locations ADD CONSTRAINT non_pickable_expired CHECK (purpose <> 'EXPIRED' OR NOT is_pickable);

-- Lock the warehouse before document creation so deactivation cannot race a new draft.
CREATE FUNCTION wms_document_active_warehouse() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE active_status text;
BEGIN
  SELECT status INTO active_status FROM warehouses WHERE id = NEW.warehouse_id FOR SHARE;
  IF active_status IS DISTINCT FROM 'ACTIVE' THEN RAISE EXCEPTION 'Kho đã ngừng hoạt động'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER receipts_active_warehouse BEFORE INSERT ON receipts FOR EACH ROW EXECUTE FUNCTION wms_document_active_warehouse();
CREATE TRIGGER movements_active_warehouse BEFORE INSERT ON movement_tasks FOR EACH ROW EXECUTE FUNCTION wms_document_active_warehouse();
CREATE TRIGGER outbound_active_warehouse BEFORE INSERT ON outbound_orders FOR EACH ROW EXECUTE FUNCTION wms_document_active_warehouse();
CREATE TRIGGER counts_active_warehouse BEFORE INSERT ON cycle_count_sessions FOR EACH ROW EXECUTE FUNCTION wms_document_active_warehouse();

ALTER TABLE movement_tasks ADD COLUMN destination_warehouse_id bigint REFERENCES warehouses(id);
CREATE TABLE operation_assignments (
 id bigserial PRIMARY KEY, warehouse_id bigint NOT NULL REFERENCES warehouses(id),
 document_type varchar(20) NOT NULL CHECK (document_type IN ('INBOUND','OUTBOUND','PUTAWAY','TRANSFER','COUNT')),
 document_id bigint NOT NULL, assigned_to bigint NOT NULL REFERENCES users(id),
 status varchar(30) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL','APPROVED','REJECTED')),
 approved_by bigint REFERENCES users(id), approved_at timestamptz,
 created_by bigint NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 updated_by bigint NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (document_type, document_id),
 CHECK (approved_by IS NULL OR (approved_by <> assigned_to AND approved_by <> created_by))
);
CREATE INDEX operation_assignments_warehouse_id_assigned_to_status_idx ON operation_assignments(warehouse_id, assigned_to, status);
CREATE TRIGGER operation_assignments_audit BEFORE INSERT OR UPDATE ON operation_assignments FOR EACH ROW EXECUTE FUNCTION wms_audit_row();

DO $$ BEGIN
  PERFORM set_config('app.actor_user_id', (SELECT id::text FROM users ORDER BY id LIMIT 1), true);
INSERT INTO permissions(code, module, action, description, created_by, updated_by)
 SELECT code, 'OPERATION', action, description, actor.id, actor.id FROM
 (VALUES ('OPERATION.READ','READ','Read operational assignments'), ('OPERATION.ASSIGN','ASSIGN','Assign operational staff'), ('OPERATION.APPROVE','APPROVE','Approve independently')) AS p(code,action,description)
 CROSS JOIN (SELECT id FROM users ORDER BY id LIMIT 1) actor ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions(role_id, permission_id, created_by, updated_by)
 SELECT DISTINCT rp.role_id, newp.id, rp.created_by, rp.created_by FROM role_permissions rp JOIN permissions oldp ON oldp.id = rp.permission_id
 JOIN permissions newp ON newp.code IN ('OPERATION.READ','OPERATION.ASSIGN')
 WHERE oldp.code IN ('INBOUND.RECEIVE','OUTBOUND.PICK','PUTAWAY.CONFIRM','TRANSFER.EXECUTE','STOCK.ADJUST','STOCK.APPROVE')
 ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id, permission_id, created_by, updated_by)
 SELECT DISTINCT rp.role_id, newp.id, rp.created_by, rp.created_by FROM role_permissions rp JOIN permissions oldp ON oldp.id = rp.permission_id
 JOIN permissions newp ON newp.code = 'OPERATION.APPROVE' WHERE oldp.code = 'STOCK.APPROVE' ON CONFLICT DO NOTHING;

END $$;
