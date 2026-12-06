-- BR-F-01..05: every mutable table has a complete, database-owned audit trail.
CREATE OR REPLACE FUNCTION public.wms_audit_row() RETURNS trigger AS $$
DECLARE actor_id bigint;
BEGIN
  actor_id := NULLIF(current_setting('app.actor_user_id', true), '')::bigint;
  IF actor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = actor_id) THEN
    RAISE EXCEPTION 'valid app.actor_user_id is required';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := CURRENT_TIMESTAMP;
    NEW.created_by := actor_id;
  ELSIF NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'created audit fields cannot be modified';
  END IF;
  NEW.updated_at := CURRENT_TIMESTAMP;
  NEW.updated_by := actor_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE public.role_permissions
  ADD COLUMN updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN updated_by BIGINT;
UPDATE public.role_permissions SET updated_at = created_at;
ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_updated_by_fkey
FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users','roles','permissions','user_roles','role_permissions','warehouses','locations',
    'categories','suppliers','uoms','skus','sku_suppliers','sku_uoms',
    'sku_barcodes','lots','inventory','inventory_reservations',
    'reference_types','movement_types'
  ] LOOP
    IF table_name IN ('users','user_roles') THEN
      EXECUTE format('DROP TRIGGER %I ON public.%I', table_name || '_auth_actor_audit', table_name);
    END IF;
    EXECUTE format('UPDATE public.%I SET created_by = 1000 WHERE created_by IS NULL', table_name);
    EXECUTE format('UPDATE public.%I SET updated_by = COALESCE(created_by, 1000) WHERE updated_by IS NULL', table_name);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN created_by SET NOT NULL, ALTER COLUMN updated_by SET NOT NULL', table_name);
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', table_name, table_name || '_created_by_fkey');
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE CASCADE', table_name, table_name || '_created_by_fkey');
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', table_name, table_name || '_updated_by_fkey');
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE CASCADE', table_name, table_name || '_updated_by_fkey');
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.wms_audit_row()', table_name || '_wms_audit', table_name);
  END LOOP;
END;
$$;

-- BR-F-03: the physical ledger must be append-only.
CREATE OR REPLACE FUNCTION public.wms_ledger_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'stock_ledger is append-only';
END;
$$ LANGUAGE plpgsql;
UPDATE public.stock_ledger SET created_by = 1000 WHERE created_by IS NULL;
ALTER TABLE public.stock_ledger ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE public.stock_ledger DROP CONSTRAINT stock_ledger_created_by_fkey;
ALTER TABLE public.stock_ledger ADD CONSTRAINT stock_ledger_created_by_fkey
FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TRIGGER stock_ledger_immutable BEFORE UPDATE OR DELETE ON public.stock_ledger
FOR EACH ROW EXECUTE FUNCTION public.wms_ledger_immutable();

CREATE OR REPLACE FUNCTION public.wms_ledger_insert() RETURNS trigger AS $$
DECLARE actor_id bigint; movement_direction text; reversed public.stock_ledger%ROWTYPE;
BEGIN
  actor_id := NULLIF(current_setting('app.actor_user_id', true), '')::bigint;
  IF actor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = actor_id) THEN
    RAISE EXCEPTION 'valid app.actor_user_id is required';
  END IF;
  SELECT direction INTO movement_direction FROM public.movement_types WHERE id = NEW.movement_type_id;
  IF movement_direction NOT IN ('IN', 'OUT', 'EITHER')
    OR (movement_direction = 'IN' AND NEW.qty_change <= 0)
    OR (movement_direction = 'OUT' AND NEW.qty_change >= 0)
    OR NEW.qty_after <> NEW.qty_before + NEW.qty_change OR NEW.qty_after < 0 THEN
    RAISE EXCEPTION 'invalid stock ledger quantity or movement direction';
  END IF;
  IF NEW.reversal_of_id IS NOT NULL THEN
    SELECT * INTO reversed FROM public.stock_ledger WHERE id = NEW.reversal_of_id;
    IF reversed.id IS NULL OR reversed.location_id <> NEW.location_id
      OR reversed.sku_id <> NEW.sku_id
      OR reversed.lot_id IS DISTINCT FROM NEW.lot_id
      OR reversed.qty_change <> -NEW.qty_change THEN
      RAISE EXCEPTION 'reversal must offset the referenced ledger entry';
    END IF;
  END IF;
  NEW.created_at := CURRENT_TIMESTAMP;
  NEW.created_by := actor_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER stock_ledger_insert BEFORE INSERT ON public.stock_ledger
FOR EACH ROW EXECUTE FUNCTION public.wms_ledger_insert();

-- BR-D-01, BR-D-02, BR-D-03: nonnegative balances and one row for null lots.
ALTER TABLE public.inventory ADD CONSTRAINT inventory_quantities_valid
CHECK (qty_on_hand >= 0 AND qty_reserved >= 0 AND qty_reserved <= qty_on_hand
  AND qty_available = qty_on_hand - qty_reserved);
CREATE OR REPLACE FUNCTION public.wms_inventory_available() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.qty_available IS DISTINCT FROM OLD.qty_available THEN
    RAISE EXCEPTION 'qty_available is calculated; update physical and reserved quantities instead';
  END IF;
  NEW.qty_available := NEW.qty_on_hand - NEW.qty_reserved;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER inventory_available BEFORE INSERT OR UPDATE ON public.inventory
FOR EACH ROW EXECUTE FUNCTION public.wms_inventory_available();
CREATE UNIQUE INDEX inventory_null_lot_unique ON public.inventory(location_id, sku_id) WHERE lot_id IS NULL;

-- BR-C-04, BR-C-08 and BR-D-05.
ALTER TABLE public.sku_uoms ADD CONSTRAINT sku_uom_factor_valid
CHECK ((NOT is_base OR factor_to_base = 1)
  AND (conversion_type <> 'FIXED' OR factor_to_base > 0));
CREATE UNIQUE INDEX sku_one_active_base_uom ON public.sku_uoms(sku_id) WHERE is_active AND is_base;
CREATE UNIQUE INDEX sku_one_preferred_supplier ON public.sku_suppliers(sku_id)
WHERE status = 'ACTIVE' AND is_preferred;
ALTER TABLE public.lots ADD CONSTRAINT lot_expiry_order_valid
CHECK (expiry_date IS NULL OR manufactured_at IS NULL OR expiry_date >= manufactured_at);

CREATE OR REPLACE FUNCTION public.wms_active_sku_base_uom() RETURNS trigger AS $$
DECLARE sku_key bigint;
BEGIN
  IF TG_TABLE_NAME = 'skus' THEN sku_key := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN sku_key := OLD.sku_id;
  ELSE sku_key := NEW.sku_id; END IF;
  IF EXISTS (SELECT 1 FROM public.skus WHERE id = sku_key AND status = 'ACTIVE')
    AND (SELECT COUNT(*) FROM public.sku_uoms
         WHERE sku_id = sku_key AND is_active AND is_base) <> 1 THEN
    RAISE EXCEPTION 'ACTIVE SKU % requires exactly one active base UoM', sku_key;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER skus_active_base_uom AFTER INSERT OR UPDATE ON public.skus
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_active_sku_base_uom();
CREATE CONSTRAINT TRIGGER sku_uoms_active_base_uom AFTER INSERT OR UPDATE OR DELETE ON public.sku_uoms
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_active_sku_base_uom();

CREATE OR REPLACE FUNCTION public.wms_sku_uom_history() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.sku_id <> OLD.sku_id THEN
    RAISE EXCEPTION 'SKU-UoM association cannot move to another SKU';
  END IF;
  IF OLD.is_base AND (EXISTS (SELECT 1 FROM public.inventory WHERE sku_id = OLD.sku_id)
      OR EXISTS (SELECT 1 FROM public.stock_ledger WHERE sku_id = OLD.sku_id)) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'base UoM cannot change after inventory or ledger exists';
    END IF;
    IF NOT NEW.is_base OR NOT NEW.is_active OR NEW.uom_id <> OLD.uom_id OR
      NEW.factor_to_base IS DISTINCT FROM OLD.factor_to_base THEN
    RAISE EXCEPTION 'base UoM cannot change after inventory or ledger exists';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER sku_uom_history BEFORE UPDATE OR DELETE ON public.sku_uoms
FOR EACH ROW EXECUTE FUNCTION public.wms_sku_uom_history();

CREATE OR REPLACE FUNCTION public.wms_lot_expiry() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.skus WHERE id = NEW.sku_id AND is_expiry_tracked)
    AND NEW.expiry_date IS NULL THEN
    RAISE EXCEPTION 'expiry-tracked SKU requires lot expiry_date';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER lots_expiry BEFORE INSERT OR UPDATE ON public.lots
FOR EACH ROW EXECUTE FUNCTION public.wms_lot_expiry();

-- BR-B-02..06: keep the location tree and pick eligibility consistent.
CREATE OR REPLACE FUNCTION public.wms_location_rules() RETURNS trigger AS $$
DECLARE parent_row public.locations%ROWTYPE; warehouse_code text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.warehouse_id <> OLD.warehouse_id THEN
    RAISE EXCEPTION 'location warehouse cannot change';
  END IF;
  IF NEW.parent_id IS NULL THEN
    IF NEW.location_type <> 'ZONE' THEN RAISE EXCEPTION 'root location must be ZONE'; END IF;
    SELECT code INTO warehouse_code FROM public.warehouses WHERE id = NEW.warehouse_id;
    NEW.full_path := warehouse_code || '/' || NEW.code;
  ELSE
    SELECT * INTO parent_row FROM public.locations WHERE id = NEW.parent_id;
    IF parent_row.id IS NULL OR parent_row.warehouse_id <> NEW.warehouse_id
      OR (parent_row.location_type = 'ZONE' AND NEW.location_type <> 'AISLE')
      OR (parent_row.location_type = 'AISLE' AND NEW.location_type <> 'RACK')
      OR (parent_row.location_type = 'RACK' AND NEW.location_type <> 'BIN')
      OR parent_row.location_type = 'BIN' THEN
      RAISE EXCEPTION 'invalid location parent or warehouse';
    END IF;
    NEW.full_path := parent_row.full_path || '/' || NEW.code;
  END IF;
  IF NEW.purpose IN ('QC','DAMAGED') AND NEW.is_pickable THEN
    RAISE EXCEPTION 'QC and damaged locations cannot be pickable';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active AND NOT NEW.is_active AND
    EXISTS (SELECT 1 FROM public.inventory i WHERE i.location_id = NEW.id AND
      (i.qty_on_hand > 0 OR EXISTS (SELECT 1 FROM public.inventory_reservations r
         WHERE r.inventory_id = i.id AND r.status = 'ACTIVE'))) THEN
    RAISE EXCEPTION 'location has stock or active reservations';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER locations_rules BEFORE INSERT OR UPDATE ON public.locations
FOR EACH ROW EXECUTE FUNCTION public.wms_location_rules();
CREATE OR REPLACE FUNCTION public.wms_location_descendants() RETURNS trigger AS $$
BEGIN
  IF NEW.full_path IS DISTINCT FROM OLD.full_path THEN
    UPDATE public.locations SET full_path = NEW.full_path || '/' || code WHERE parent_id = NEW.id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER locations_descendants AFTER UPDATE ON public.locations
FOR EACH ROW EXECUTE FUNCTION public.wms_location_descendants();
CREATE UNIQUE INDEX locations_warehouse_full_path_unique ON public.locations(warehouse_id, full_path)
WHERE full_path IS NOT NULL;

-- BR-D-04, BR-D-05: inventory lot and location must match its SKU and warehouse.
CREATE OR REPLACE FUNCTION public.wms_inventory_rules() RETURNS trigger AS $$
DECLARE location_row public.locations%ROWTYPE; sku_row public.skus%ROWTYPE; lot_row public.lots%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.location_id <> OLD.location_id OR NEW.sku_id <> OLD.sku_id
      OR NEW.lot_id IS DISTINCT FROM OLD.lot_id OR NEW.warehouse_id <> OLD.warehouse_id) THEN
    RAISE EXCEPTION 'inventory identity cannot change; transfer through ledger';
  END IF;
  SELECT * INTO location_row FROM public.locations WHERE id = NEW.location_id;
  SELECT * INTO sku_row FROM public.skus WHERE id = NEW.sku_id;
  IF location_row.location_type <> 'BIN' OR location_row.warehouse_id <> NEW.warehouse_id THEN
    RAISE EXCEPTION 'inventory requires a BIN in the same warehouse';
  END IF;
  IF sku_row.is_lot_tracked AND NEW.lot_id IS NULL OR
     NOT sku_row.is_lot_tracked AND NEW.lot_id IS NOT NULL THEN
    RAISE EXCEPTION 'inventory lot does not match SKU tracking policy';
  END IF;
  IF NEW.lot_id IS NOT NULL THEN
    SELECT * INTO lot_row FROM public.lots WHERE id = NEW.lot_id;
    IF lot_row.sku_id <> NEW.sku_id OR
      (sku_row.is_expiry_tracked AND lot_row.expiry_date IS NULL) THEN
      RAISE EXCEPTION 'inventory lot is invalid for SKU';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER inventory_rules BEFORE INSERT OR UPDATE ON public.inventory
FOR EACH ROW EXECUTE FUNCTION public.wms_inventory_rules();

-- BR-D-07: compare active reservations after the whole transaction completes.
CREATE OR REPLACE FUNCTION public.wms_reservation_balance() RETURNS trigger AS $$
DECLARE inventory_key bigint; reserved numeric; active_total numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    inventory_key := OLD.inventory_id;
  ELSIF TG_TABLE_NAME = 'inventory' THEN
    inventory_key := NEW.id;
  ELSE
    inventory_key := NEW.inventory_id;
  END IF;
  SELECT qty_reserved INTO reserved FROM public.inventory WHERE id = inventory_key;
  IF FOUND THEN
    SELECT COALESCE(SUM(quantity), 0) INTO active_total
    FROM public.inventory_reservations WHERE inventory_id = inventory_key AND status = 'ACTIVE';
    IF active_total <> reserved THEN
      RAISE EXCEPTION 'active reservation total differs from inventory.qty_reserved for inventory %', inventory_key;
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER inventory_reservation_balance AFTER INSERT OR UPDATE ON public.inventory
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_reservation_balance();
CREATE CONSTRAINT TRIGGER reservation_balance AFTER INSERT OR UPDATE OR DELETE ON public.inventory_reservations
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_reservation_balance();
ALTER TABLE public.inventory_reservations ADD CONSTRAINT reservation_quantity_positive CHECK (quantity > 0);
CREATE OR REPLACE FUNCTION public.wms_reservation_identity() RETURNS trigger AS $$
BEGIN
  IF NEW.inventory_id <> OLD.inventory_id THEN
    RAISE EXCEPTION 'reservation inventory cannot change';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER reservation_identity BEFORE UPDATE ON public.inventory_reservations
FOR EACH ROW EXECUTE FUNCTION public.wms_reservation_identity();

-- BR-E-04: every physical balance must reconcile to the append-only ledger.
CREATE OR REPLACE FUNCTION public.wms_ledger_balance() RETURNS trigger AS $$
DECLARE location_key bigint; sku_key bigint; lot_key bigint; balance numeric; ledger_total numeric;
BEGIN
  location_key := COALESCE(NEW.location_id, OLD.location_id);
  sku_key := COALESCE(NEW.sku_id, OLD.sku_id);
  lot_key := COALESCE(NEW.lot_id, OLD.lot_id);
  SELECT COALESCE(SUM(qty_on_hand), 0) INTO balance FROM public.inventory
  WHERE location_id = location_key AND sku_id = sku_key AND lot_id IS NOT DISTINCT FROM lot_key;
  SELECT COALESCE(SUM(qty_change), 0) INTO ledger_total FROM public.stock_ledger
  WHERE location_id = location_key AND sku_id = sku_key AND lot_id IS NOT DISTINCT FROM lot_key;
  IF balance <> ledger_total THEN
    RAISE EXCEPTION 'stock ledger does not reconcile for location %, SKU %, lot %', location_key, sku_key, lot_key;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER inventory_ledger_balance AFTER INSERT OR UPDATE ON public.inventory
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_ledger_balance();
CREATE CONSTRAINT TRIGGER ledger_balance AFTER INSERT ON public.stock_ledger
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wms_ledger_balance();

-- Reject pre-existing inconsistent data; deferred triggers only inspect future writes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.skus s WHERE s.status = 'ACTIVE' AND
    (SELECT COUNT(*) FROM public.sku_uoms u WHERE u.sku_id = s.id AND u.is_active AND u.is_base) <> 1) THEN
    RAISE EXCEPTION 'existing ACTIVE SKU has no unique active base UoM';
  END IF;
  IF EXISTS (SELECT 1 FROM public.inventory i WHERE i.qty_reserved <>
    (SELECT COALESCE(SUM(r.quantity), 0) FROM public.inventory_reservations r
     WHERE r.inventory_id = i.id AND r.status = 'ACTIVE')) THEN
    RAISE EXCEPTION 'existing inventory reservations do not reconcile';
  END IF;
  IF EXISTS (
    SELECT 1 FROM (
      SELECT location_id, sku_id, lot_id, SUM(qty_on_hand) AS quantity
      FROM public.inventory GROUP BY location_id, sku_id, lot_id
    ) i FULL JOIN (
      SELECT location_id, sku_id, lot_id, SUM(qty_change) AS quantity
      FROM public.stock_ledger GROUP BY location_id, sku_id, lot_id
    ) l ON i.location_id = l.location_id AND i.sku_id = l.sku_id
       AND i.lot_id IS NOT DISTINCT FROM l.lot_id
    WHERE COALESCE(i.quantity, 0) <> COALESCE(l.quantity, 0)
  ) THEN RAISE EXCEPTION 'existing stock ledger does not reconcile'; END IF;
END;
$$;
