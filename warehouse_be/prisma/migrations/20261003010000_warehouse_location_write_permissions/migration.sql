DO $$
DECLARE
  actor_id bigint;
BEGIN
  SELECT id INTO actor_id FROM public.users WHERE upper(username) = 'SYSTEM' LIMIT 1;
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'SYSTEM audit actor is required to migrate permissions';
  END IF;

  PERFORM set_config('app.actor_user_id', actor_id::text, true);

  INSERT INTO public.permissions (code, module, action, description, created_by, updated_by)
  VALUES
    ('WAREHOUSE.UPDATE', 'WAREHOUSE', 'UPDATE', 'Update warehouses', actor_id, actor_id),
    ('WAREHOUSE.DELETE', 'WAREHOUSE', 'DELETE', 'Deactivate warehouses', actor_id, actor_id),
    ('LOCATION.UPDATE', 'LOCATION', 'UPDATE', 'Update locations', actor_id, actor_id),
    ('LOCATION.DELETE', 'LOCATION', 'DELETE', 'Deactivate locations', actor_id, actor_id)
  ON CONFLICT (code) DO UPDATE SET
    module = EXCLUDED.module,
    action = EXCLUDED.action,
    description = EXCLUDED.description,
    is_active = true,
    updated_by = actor_id;

  INSERT INTO public.role_permissions (role_id, permission_id, created_by, updated_by)
  SELECT r.id, p.id, actor_id, actor_id
  FROM public.roles r
  CROSS JOIN public.permissions p
  WHERE r.code = 'ADMIN'
    AND p.code IN ('WAREHOUSE.UPDATE', 'WAREHOUSE.DELETE', 'LOCATION.UPDATE', 'LOCATION.DELETE')
  ON CONFLICT (role_id, permission_id) DO NOTHING;
END $$;
