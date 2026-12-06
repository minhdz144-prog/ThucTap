-- Additive history: existing shipped orders and ledger entries are left intact.
CREATE TABLE outbound_dispatches (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES outbound_orders(id),
  request_key VARCHAR(100) NOT NULL,
  fingerprint VARCHAR(64) NOT NULL,
  carrier_name VARCHAR(200) NOT NULL,
  tracking_number VARCHAR(100),
  note VARCHAR(500),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT NOT NULL REFERENCES users(id),
  CONSTRAINT outbound_dispatches_order_id_request_key_key UNIQUE(order_id, request_key)
);
CREATE INDEX outbound_dispatches_order_id_created_at_id_idx ON outbound_dispatches(order_id, created_at, id);
CREATE TABLE outbound_dispatch_packages (
  id BIGSERIAL PRIMARY KEY,
  dispatch_id BIGINT NOT NULL REFERENCES outbound_dispatches(id),
  package_id BIGINT NOT NULL UNIQUE REFERENCES outbound_packages(id),
  package_no VARCHAR(100) NOT NULL,
  weight DECIMAL(18,4),
  contents JSONB NOT NULL
);
CREATE INDEX outbound_dispatch_packages_dispatch_id_idx ON outbound_dispatch_packages(dispatch_id);

CREATE FUNCTION wms_dispatch_append_only() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Dispatch history is append-only';
END;
$$;
CREATE TRIGGER outbound_dispatches_immutable BEFORE UPDATE OR DELETE ON outbound_dispatches
FOR EACH ROW EXECUTE FUNCTION wms_dispatch_append_only();
CREATE TRIGGER outbound_dispatch_packages_immutable BEFORE UPDATE OR DELETE ON outbound_dispatch_packages
FOR EACH ROW EXECUTE FUNCTION wms_dispatch_append_only();

CREATE FUNCTION wms_dispatch_actor() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE actor BIGINT := NULLIF(current_setting('app.actor_user_id', true), '')::BIGINT;
BEGIN
  IF actor IS NULL OR actor <> NEW.created_by THEN RAISE EXCEPTION 'Dispatch actor context is required'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER outbound_dispatches_actor BEFORE INSERT ON outbound_dispatches
FOR EACH ROW EXECUTE FUNCTION wms_dispatch_actor();

ALTER TABLE outbound_orders DROP CONSTRAINT outbound_order_status;
ALTER TABLE outbound_orders ADD CONSTRAINT outbound_order_status CHECK (status IN ('DRAFT','ALLOCATED','SHORTAGE','RESERVED','PICKING','STAGED','PACKING','PACKED','PARTIALLY_SHIPPED','SHIPPED','CANCELLED'));
