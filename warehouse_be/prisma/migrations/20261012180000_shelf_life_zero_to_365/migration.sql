-- Expand the customer shelf-life range while retaining existing order/line values.
ALTER TABLE outbound_orders DROP CONSTRAINT outbound_orders_minimum_shelf_life_days_check;
ALTER TABLE outbound_orders ADD CONSTRAINT outbound_orders_minimum_shelf_life_days_check
  CHECK (minimum_shelf_life_days BETWEEN 0 AND 365);
ALTER TABLE outbound_order_lines DROP CONSTRAINT outbound_line_shelf_life;
ALTER TABLE outbound_order_lines ADD CONSTRAINT outbound_line_shelf_life
  CHECK (minimum_shelf_life_days IS NULL OR minimum_shelf_life_days BETWEEN 0 AND 365);
ALTER TABLE outbound_order_lines ALTER COLUMN minimum_shelf_life_days SET DEFAULT 2;
