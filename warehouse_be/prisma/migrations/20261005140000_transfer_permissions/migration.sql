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
    ('TRANSFER.CREATE', 'TRANSFER', 'CREATE', 'Create transfer requests', actor_id, actor_id),
    ('TRANSFER.EXECUTE', 'TRANSFER', 'EXECUTE', 'Execute internal location transfers', actor_id, actor_id)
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
  WHERE r.code IN ('ADMIN', 'WH_MANAGER')
    AND p.code IN ('TRANSFER.CREATE', 'TRANSFER.EXECUTE')
  ON CONFLICT (role_id, permission_id) DO NOTHING;
END $$;
