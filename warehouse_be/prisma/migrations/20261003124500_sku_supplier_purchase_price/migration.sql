ALTER TABLE public.sku_suppliers
ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(18, 4) DEFAULT 0;
