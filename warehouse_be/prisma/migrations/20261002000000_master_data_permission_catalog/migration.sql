-- Add master-data permissions and retain the application's MODULE.ACTION format.
DO $$
DECLARE
  audit_actor_id bigint;
BEGIN
  SELECT id INTO audit_actor_id
  FROM public.users
  WHERE upper(username) = 'SYSTEM'
    AND status = 'INACTIVE'
    AND password_hash IS NULL
  LIMIT 1;

  IF audit_actor_id IS NULL THEN
    RAISE EXCEPTION 'SYSTEM audit actor is required to seed master-data permissions';
  END IF;

  PERFORM set_config('app.actor_user_id', audit_actor_id::text, true);
END;
$$;

ALTER TABLE public.permissions
  DROP CONSTRAINT permissions_code_format,
  DROP CONSTRAINT permissions_code_matches_parts;

UPDATE public.permissions
SET module = upper(module),
    action = upper(action),
    code = upper(module) || '.' || upper(action);

WITH definitions(code, module, action, description) AS (
  VALUES
    ('CATEGORY.READ', 'CATEGORY', 'READ', 'Read categories'),
    ('CATEGORY.CREATE', 'CATEGORY', 'CREATE', 'Create categories'),
    ('CATEGORY.UPDATE', 'CATEGORY', 'UPDATE', 'Update categories'),
    ('CATEGORY.DELETE', 'CATEGORY', 'DELETE', 'Delete categories'),
    ('UOM.READ', 'UOM', 'READ', 'Read units of measure'),
    ('UOM.CREATE', 'UOM', 'CREATE', 'Create units of measure'),
    ('UOM.UPDATE', 'UOM', 'UPDATE', 'Update units of measure'),
    ('UOM.DELETE', 'UOM', 'DELETE', 'Delete units of measure'),
    ('SKU.READ', 'SKU', 'READ', 'Read SKUs'),
    ('SKU.CREATE', 'SKU', 'CREATE', 'Create SKUs'),
    ('SKU.UPDATE', 'SKU', 'UPDATE', 'Update SKUs'),
    ('BARCODE.CREATE', 'BARCODE', 'CREATE', 'Create barcodes'),
    ('SUPPLIER.READ', 'SUPPLIER', 'READ', 'Read suppliers'),
    ('SUPPLIER.CREATE', 'SUPPLIER', 'CREATE', 'Create suppliers'),
    ('SUPPLIER.UPDATE', 'SUPPLIER', 'UPDATE', 'Update suppliers'),
    ('WAREHOUSE.READ', 'WAREHOUSE', 'READ', 'Read warehouses'),
    ('WAREHOUSE.CREATE', 'WAREHOUSE', 'CREATE', 'Create warehouses'),
    ('LOCATION.READ', 'LOCATION', 'READ', 'Read locations'),
    ('LOCATION.CREATE', 'LOCATION', 'CREATE', 'Create locations')
)
INSERT INTO public.permissions (
  code,
  module,
  action,
  description,
  created_by,
  updated_by
)
SELECT
  definitions.code,
  definitions.module,
  definitions.action,
  definitions.description,
  users.id,
  users.id
FROM definitions
CROSS JOIN public.users
WHERE upper(users.username) = 'SYSTEM'
  AND users.status = 'INACTIVE'
  AND users.password_hash IS NULL
ON CONFLICT (code) DO UPDATE SET
  module = EXCLUDED.module,
  action = EXCLUDED.action,
  description = EXCLUDED.description;

INSERT INTO public.role_permissions (
  role_id,
  permission_id,
  created_by,
  updated_by
)
SELECT
  roles.id,
  permissions.id,
  users.id,
  users.id
FROM public.roles
CROSS JOIN public.permissions
CROSS JOIN public.users
WHERE roles.code = 'ADMIN'
  AND permissions.code IN (
    'CATEGORY.READ', 'CATEGORY.CREATE', 'CATEGORY.UPDATE', 'CATEGORY.DELETE',
    'UOM.READ', 'UOM.CREATE', 'UOM.UPDATE', 'UOM.DELETE',
    'SKU.READ', 'SKU.CREATE', 'SKU.UPDATE', 'BARCODE.CREATE',
    'SUPPLIER.READ', 'SUPPLIER.CREATE', 'SUPPLIER.UPDATE',
    'WAREHOUSE.READ', 'WAREHOUSE.CREATE', 'LOCATION.READ', 'LOCATION.CREATE'
  )
  AND upper(users.username) = 'SYSTEM'
  AND users.status = 'INACTIVE'
  AND users.password_hash IS NULL
ON CONFLICT (role_id, permission_id) DO NOTHING;

ALTER TABLE public.permissions
  ADD CONSTRAINT permissions_code_format
  CHECK (code ~ '^[A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*$'),
  ADD CONSTRAINT permissions_code_matches_parts
  CHECK (code = module || '.' || action);

CREATE OR REPLACE FUNCTION public.grant_api_permissions_for_role()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.role_permissions (
    role_id,
    permission_id,
    created_by,
    updated_by
  )
  SELECT
    NEW.id,
    permissions.id,
    (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1),
    (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1)
  FROM public.permissions
  WHERE NEW.code = 'ADMIN'
    OR (
      permissions.code = 'INVENTORY.READ'
      AND NEW.code IN (
        'WH_MANAGER',
        'SUPERVISOR',
        'INV_CONTROLLER',
        'RECEIVER',
        'PICKER',
        'VIEWER'
      )
    )
    OR (
      permissions.code IN (
        'INVENTORY.RESERVE',
        'OUTBOUND.ALLOCATE',
        'OUTBOUND.READ',
        'OUTBOUND.RELEASE'
      )
      AND NEW.code IN ('WH_MANAGER', 'SUPERVISOR', 'PICKER')
    )
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
