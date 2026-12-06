ALTER TABLE "public"."permissions"
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "public"."user_roles"
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "expires_at" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX "users_email_lower_key" ON "public"."users" (lower("email"));
CREATE UNIQUE INDEX "users_username_lower_key" ON "public"."users" (lower("username")) WHERE "username" IS NOT NULL;
CREATE UNIQUE INDEX "user_roles_global_unique" ON "public"."user_roles" ("user_id", "role_id")
  WHERE "warehouse_id" IS NULL;
