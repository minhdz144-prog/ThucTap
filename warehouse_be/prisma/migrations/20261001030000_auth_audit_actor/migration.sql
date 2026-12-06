ALTER TABLE "public"."user_roles"
  ADD COLUMN "updated_at" TIMESTAMPTZ(6),
  ADD COLUMN "updated_by" BIGINT;

UPDATE "public"."user_roles" SET "updated_at" = "created_at";
ALTER TABLE "public"."user_roles"
  ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "updated_at" SET NOT NULL;

ALTER TABLE "public"."user_roles"
  ADD CONSTRAINT "user_roles_updated_by_fkey"
  FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION "public"."auth_actor_audit"() RETURNS trigger AS $$
DECLARE
  actor_text text;
  actor_id bigint;
  system_actor_id bigint;
BEGIN
  SELECT id INTO system_actor_id FROM "public"."users"
  WHERE upper(username) = 'SYSTEM' AND status = 'INACTIVE' AND password_hash IS NULL;
  actor_text := NULLIF(current_setting('app.actor_user_id', true), '');
  IF actor_text IS NULL THEN
    -- Seed and migration jobs may pass the SYSTEM actor explicitly.
    IF TG_OP = 'INSERT' AND NEW.created_by = system_actor_id THEN
      actor_id := system_actor_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.updated_by = system_actor_id THEN
      actor_id := system_actor_id;
    ELSE
      RAISE EXCEPTION 'app.actor_user_id is required';
    END IF;
  ELSE
    actor_id := actor_text::bigint;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "public"."users" WHERE id = actor_id) THEN
    RAISE EXCEPTION 'audit actor does not exist';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := actor_id;
    NEW.updated_by := actor_id;
    NEW.created_at := CURRENT_TIMESTAMP;
    NEW.updated_at := CURRENT_TIMESTAMP;
  ELSE
    IF NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'created audit fields cannot be modified';
    END IF;
    NEW.updated_by := actor_id;
    NEW.updated_at := CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "users_auth_actor_audit" BEFORE INSERT OR UPDATE ON "public"."users"
FOR EACH ROW EXECUTE FUNCTION "public"."auth_actor_audit"();
CREATE TRIGGER "user_roles_auth_actor_audit" BEFORE INSERT OR UPDATE ON "public"."user_roles"
FOR EACH ROW EXECUTE FUNCTION "public"."auth_actor_audit"();
