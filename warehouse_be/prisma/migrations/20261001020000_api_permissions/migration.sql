WITH definitions(code, module, action) AS (
  VALUES
    ('INVENTORY.VIEW', 'INVENTORY', 'VIEW'),
    ('INVENTORY.RESERVE', 'INVENTORY', 'RESERVE'),
    ('OUTBOUND.ALLOCATE', 'OUTBOUND', 'ALLOCATE'),
    ('OUTBOUND.VIEW', 'OUTBOUND', 'VIEW'),
    ('OUTBOUND.RELEASE', 'OUTBOUND', 'RELEASE'),
    ('USER.MANAGE', 'USER', 'MANAGE')
)
INSERT INTO "public"."permissions" ("code", "module", "action", "created_by", "updated_by")
SELECT code, module, action,
  (SELECT id FROM "public"."users" WHERE upper(username) = 'SYSTEM' AND status = 'INACTIVE' AND password_hash IS NULL),
  (SELECT id FROM "public"."users" WHERE upper(username) = 'SYSTEM' AND status = 'INACTIVE' AND password_hash IS NULL)
FROM definitions
ON CONFLICT ("code") DO NOTHING;

WITH grants(role_code, permission_code) AS (
  VALUES
    ('ADMIN', 'INVENTORY.VIEW'), ('WH_MANAGER', 'INVENTORY.VIEW'),
    ('SUPERVISOR', 'INVENTORY.VIEW'), ('INV_CONTROLLER', 'INVENTORY.VIEW'),
    ('RECEIVER', 'INVENTORY.VIEW'), ('PICKER', 'INVENTORY.VIEW'),
    ('VIEWER', 'INVENTORY.VIEW'),
    ('ADMIN', 'INVENTORY.RESERVE'), ('WH_MANAGER', 'INVENTORY.RESERVE'),
    ('SUPERVISOR', 'INVENTORY.RESERVE'), ('PICKER', 'INVENTORY.RESERVE'),
    ('ADMIN', 'OUTBOUND.ALLOCATE'), ('WH_MANAGER', 'OUTBOUND.ALLOCATE'),
    ('SUPERVISOR', 'OUTBOUND.ALLOCATE'), ('PICKER', 'OUTBOUND.ALLOCATE'),
    ('ADMIN', 'OUTBOUND.VIEW'), ('WH_MANAGER', 'OUTBOUND.VIEW'),
    ('SUPERVISOR', 'OUTBOUND.VIEW'), ('PICKER', 'OUTBOUND.VIEW'),
    ('ADMIN', 'OUTBOUND.RELEASE'), ('WH_MANAGER', 'OUTBOUND.RELEASE'),
    ('SUPERVISOR', 'OUTBOUND.RELEASE'), ('PICKER', 'OUTBOUND.RELEASE'),
    ('ADMIN', 'USER.MANAGE')
)
INSERT INTO "public"."role_permissions" ("role_id", "permission_id", "created_by")
SELECT r.id, p.id,
  (SELECT id FROM "public"."users" WHERE upper(username) = 'SYSTEM' AND status = 'INACTIVE' AND password_hash IS NULL)
FROM grants g
JOIN "public"."roles" r ON r.code = g.role_code
JOIN "public"."permissions" p ON p.code = g.permission_code
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

-- Roles created after this migration receive the same initial permission matrix.
CREATE OR REPLACE FUNCTION "public"."grant_api_permissions_for_role"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "public"."role_permissions" ("role_id", "permission_id", "created_by")
  SELECT NEW.id, p.id,
    (SELECT id FROM "public"."users" WHERE upper(username) = 'SYSTEM' AND status = 'INACTIVE' AND password_hash IS NULL)
  FROM "public"."permissions" p
  WHERE (p.code = 'INVENTORY.VIEW' AND NEW.code IN
      ('ADMIN', 'WH_MANAGER', 'SUPERVISOR', 'INV_CONTROLLER', 'RECEIVER', 'PICKER', 'VIEWER'))
    OR (p.code IN ('INVENTORY.RESERVE', 'OUTBOUND.ALLOCATE', 'OUTBOUND.VIEW', 'OUTBOUND.RELEASE')
      AND NEW.code IN ('ADMIN', 'WH_MANAGER', 'SUPERVISOR', 'PICKER'))
    OR (p.code = 'USER.MANAGE' AND NEW.code = 'ADMIN')
  ON CONFLICT ("role_id", "permission_id") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "roles_api_permissions_seed" AFTER INSERT ON "public"."roles"
FOR EACH ROW EXECUTE FUNCTION "public"."grant_api_permissions_for_role"();
