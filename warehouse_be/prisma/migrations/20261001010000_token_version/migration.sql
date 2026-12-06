ALTER TABLE "public"."users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

-- Bootstrap the non-interactive audit actor before permissions are seeded.
-- Business rule BR-F-04 requires SYSTEM to have ID 1000.
DO $$
DECLARE
  existing_user "public"."users"%ROWTYPE;
BEGIN
  SELECT * INTO existing_user FROM "public"."users" WHERE lower("username") = 'system';
  IF FOUND THEN
    IF existing_user.status IS DISTINCT FROM 'INACTIVE'
      OR existing_user.password_hash IS NOT NULL
      OR existing_user.is_deleted IS DISTINCT FROM false
      OR existing_user.id <> 1000 THEN
      RAISE EXCEPTION 'SYSTEM audit actor must have ID 1000 and be inactive, undeleted, and have no password';
    END IF;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM "public"."users" WHERE id = 1000) THEN
    RAISE EXCEPTION 'users.id 1000 is occupied; cannot create required SYSTEM audit actor';
  END IF;

  INSERT INTO "public"."users"
    (id, username, email, full_name, status, is_deleted, password_hash, created_by, updated_by)
  VALUES
    (1000, 'SYSTEM', 'system@freshlink.example', 'System audit actor',
     'INACTIVE', false, NULL, 1000, 1000);

  PERFORM setval(pg_get_serial_sequence('public.users', 'id'),
    (SELECT MAX(id) FROM "public"."users"), true);
END;
$$;
