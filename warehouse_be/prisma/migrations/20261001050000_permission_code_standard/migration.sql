-- Permission codes are a closed application catalog and always use
-- lowercase resource:action naming (for example user:create).
DO $$
DECLARE audit_actor_id bigint;
BEGIN
  SELECT id INTO audit_actor_id
  FROM public.users
  WHERE upper(username) = 'SYSTEM'
    AND status = 'INACTIVE'
    AND password_hash IS NULL
  LIMIT 1;

  IF audit_actor_id IS NULL THEN
    RAISE EXCEPTION 'SYSTEM audit actor is required to migrate permissions';
  END IF;

  PERFORM set_config('app.actor_user_id', audit_actor_id::text, true);
END;
$$;

-- Preserve permission IDs so all existing role assignments remain intact.
UPDATE public.permissions
SET code = CASE code
    WHEN 'INVENTORY.VIEW' THEN 'inventory:read'
    WHEN 'INVENTORY.RESERVE' THEN 'inventory:reserve'
    WHEN 'OUTBOUND.ALLOCATE' THEN 'outbound:allocate'
    WHEN 'OUTBOUND.VIEW' THEN 'outbound:read'
    WHEN 'OUTBOUND.RELEASE' THEN 'outbound:release'
    WHEN 'USER.MANAGE' THEN 'user:read'
    WHEN 'INBOUND.RECEIVE' THEN 'inbound:receive'
    ELSE code
  END
WHERE code IN (
  'INVENTORY.VIEW',
  'INVENTORY.RESERVE',
  'OUTBOUND.ALLOCATE',
  'OUTBOUND.VIEW',
  'OUTBOUND.RELEASE',
  'USER.MANAGE',
  'INBOUND.RECEIVE'
);

WITH definitions(code, resource, action, description) AS (
  VALUES
    ('user:create', 'user', 'create', 'Create users'),
    ('user:read', 'user', 'read', 'Read users and roles'),
    ('user:update', 'user', 'update', 'Update users and role assignments'),
    ('user:delete', 'user', 'delete', 'Delete users'),
    ('inventory:read', 'inventory', 'read', 'Read inventory balances'),
    ('inventory:reserve', 'inventory', 'reserve', 'Reserve inventory'),
    ('outbound:allocate', 'outbound', 'allocate', 'Allocate outbound inventory'),
    ('outbound:read', 'outbound', 'read', 'Read outbound operations'),
    ('outbound:release', 'outbound', 'release', 'Release outbound reservations'),
    ('inbound:create', 'inbound', 'create', 'Create inbound operations'),
    ('inbound:receive', 'inbound', 'receive', 'Receive inbound goods'),
    ('putaway:confirm', 'putaway', 'confirm', 'Confirm putaway operations'),
    ('stock:adjust', 'stock', 'adjust', 'Adjust stock balances')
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
  definitions.resource,
  definitions.action,
  definitions.description,
  (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1),
  (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1)
FROM definitions
ON CONFLICT (code) DO UPDATE SET
  module = EXCLUDED.module,
  action = EXCLUDED.action,
  description = EXCLUDED.description;

-- ADMIN receives the complete catalog. Existing non-admin grants are retained
-- because legacy permission rows were renamed without changing their IDs.
INSERT INTO public.role_permissions (
  role_id,
  permission_id,
  created_by,
  updated_by
)
SELECT
  roles.id,
  permissions.id,
  (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1),
  (SELECT id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1)
FROM public.roles
CROSS JOIN public.permissions
WHERE roles.code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Roles created later receive the same default matrix using standardized codes.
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
      permissions.code = 'inventory:read'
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
        'inventory:reserve',
        'outbound:allocate',
        'outbound:read',
        'outbound:release'
      )
      AND NEW.code IN ('WH_MANAGER', 'SUPERVISOR', 'PICKER')
    )
  ON CONFLICT (role_id, permission_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE public.permissions
  ADD CONSTRAINT permissions_code_format
  CHECK (code ~ '^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$'),
  ADD CONSTRAINT permissions_code_matches_parts
  CHECK (code = module || ':' || action);
