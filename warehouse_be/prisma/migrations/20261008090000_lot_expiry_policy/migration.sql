CREATE INDEX IF NOT EXISTS lots_status_expiry_date_idx ON public.lots(status, expiry_date);

-- The destructive operation has its own permission. Only the ADMIN seed role
-- receives the new grant automatically; warehouse roles are explicitly managed.
DO $$
DECLARE actor_id bigint; dispose_permission_id bigint; admin_role_id bigint;
BEGIN
  SELECT id INTO actor_id FROM public.users WHERE upper(username) = 'SYSTEM'
    AND status = 'INACTIVE' AND password_hash IS NULL AND is_deleted = false LIMIT 1;
  IF actor_id IS NULL THEN RAISE EXCEPTION 'SYSTEM audit actor is required'; END IF;
  PERFORM set_config('app.actor_user_id', actor_id::text, true);
  INSERT INTO public.permissions(code, module, action, description, created_by, updated_by)
  VALUES ('INVENTORY.DISPOSE', 'INVENTORY', 'DISPOSE', 'Dispose near-expiry or expired inventory lots', actor_id, actor_id)
  ON CONFLICT(code) DO NOTHING;
  SELECT id INTO dispose_permission_id FROM public.permissions WHERE code = 'INVENTORY.DISPOSE';
  SELECT id INTO admin_role_id FROM public.roles WHERE code = 'ADMIN';
  IF admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions(role_id, permission_id, created_by, updated_by)
    VALUES (admin_role_id, dispose_permission_id, actor_id, actor_id)
    ON CONFLICT(role_id, permission_id) DO NOTHING;
  END IF;
END;
$$;
