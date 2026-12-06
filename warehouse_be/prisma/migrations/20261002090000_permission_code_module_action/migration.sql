-- Permission codes use uppercase MODULE.ACTION naming (for example USER.CREATE).
-- Existing permission IDs are preserved so role assignments remain intact.
ALTER TABLE public.permissions
  DROP CONSTRAINT IF EXISTS permissions_code_format,
  DROP CONSTRAINT IF EXISTS permissions_code_matches_parts;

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

  UPDATE public.permissions
  SET
    code = upper(module) || '.' || upper(action),
    module = upper(module),
    action = upper(action);
END;
$$;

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
