BEGIN;

-- CreateTable
CREATE TABLE "public"."audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT,
    "user_email" VARCHAR(255),
    "action" VARCHAR(100) NOT NULL,
    "method" VARCHAR(10) NOT NULL,
    "endpoint" VARCHAR(500) NOT NULL,
    "ip_address" VARCHAR(50),
    "user_agent" VARCHAR(500),
    "status_code" INTEGER NOT NULL,
    "execution_time_ms" INTEGER NOT NULL,
    "request_params" JSONB,
    "request_body" JSONB,
    "response_body" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "public"."audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_method_status_code_idx" ON "public"."audit_logs"("method", "status_code");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "public"."audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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
    ('AUDIT_LOG.READ', 'AUDIT_LOG', 'READ', 'Read API audit logs', actor_id, actor_id)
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
  WHERE r.code IN ('ADMIN')
    AND p.code IN ('AUDIT_LOG.READ')
  ON CONFLICT (role_id, permission_id) DO NOTHING;
END $$;

COMMIT;
