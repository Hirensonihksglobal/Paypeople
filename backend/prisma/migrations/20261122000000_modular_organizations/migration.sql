-- Modular Organizations Migration
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SYSTEM_ADMIN';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'ORG_ADMIN';

CREATE TABLE IF NOT EXISTS "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(140) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "logo_url" TEXT,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "date_format" VARCHAR(20) NOT NULL DEFAULT 'YYYY-MM-DD',
    "time_format" VARCHAR(10) NOT NULL DEFAULT 'HH:mm',
    "week_start_day" SMALLINT NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organizations_code_key" ON "organizations"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_slug_key" ON "organizations"("slug");

CREATE TABLE IF NOT EXISTS "organization_modules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "module_id" VARCHAR(40) NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "settings" JSONB DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_modules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "organization_modules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_modules_organization_id_module_id_key" ON "organization_modules"("organization_id", "module_id");
CREATE INDEX IF NOT EXISTS "organization_modules_organization_id_is_enabled_idx" ON "organization_modules"("organization_id", "is_enabled");

CREATE TABLE IF NOT EXISTS "organization_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "organization_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_settings_organization_id_category_key" ON "organization_settings"("organization_id", "category");

CREATE TABLE IF NOT EXISTS "custom_fields" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL DEFAULT 'employee',
    "field_name" VARCHAR(60) NOT NULL,
    "field_label" VARCHAR(100) NOT NULL,
    "field_type" VARCHAR(20) NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "options" JSONB,
    "section" VARCHAR(40) NOT NULL DEFAULT 'additional',
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_fields_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_fields_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "custom_fields_organization_id_entity_type_field_name_key" ON "custom_fields"("organization_id", "entity_type", "field_name");

CREATE TABLE IF NOT EXISTS "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID,
    "module_id" VARCHAR(40) NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "message" TEXT NOT NULL,
    "type" VARCHAR(40) NOT NULL DEFAULT 'INFO',
    "link" VARCHAR(255),
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "notifications_organization_id_user_id_is_read_idx" ON "notifications"("organization_id", "user_id", "is_read");

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "custom_values" JSONB DEFAULT '{}';
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "working_schedules" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "time_off_types" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "salary_structures" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "payruns" ADD COLUMN IF NOT EXISTS "organization_id" UUID;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_organization_id_fkey') THEN
        ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employees_organization_id_fkey') THEN
        ALTER TABLE "employees" ADD CONSTRAINT "employees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'departments_organization_id_fkey') THEN
        ALTER TABLE "departments" ADD CONSTRAINT "departments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_organization_id_fkey') THEN
        ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'working_schedules_organization_id_fkey') THEN
        ALTER TABLE "working_schedules" ADD CONSTRAINT "working_schedules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'time_off_types_organization_id_fkey') THEN
        ALTER TABLE "time_off_types" ADD CONSTRAINT "time_off_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salary_structures_organization_id_fkey') THEN
        ALTER TABLE "salary_structures" ADD CONSTRAINT "salary_structures_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payruns_organization_id_fkey') THEN
        ALTER TABLE "payruns" ADD CONSTRAINT "payruns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "employees_organization_id_idx" ON "employees"("organization_id");

-- Seed default organization
INSERT INTO "organizations" ("id", "name", "code", "slug", "currency", "timezone", "is_active")
VALUES ('00000000-0000-0000-0000-000000000001', 'Pay365 Global Corp', 'ORG-DEFAULT', 'pay365-global', 'INR', 'Asia/Kolkata', true)
ON CONFLICT ("code") DO NOTHING;

-- Link existing records to default org
UPDATE "users" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "employees" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "departments" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "jobs" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "working_schedules" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "time_off_types" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "salary_structures" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;
UPDATE "payruns" SET "organization_id" = '00000000-0000-0000-0000-000000000001' WHERE "organization_id" IS NULL;

-- Seed default modules for default org
INSERT INTO "organization_modules" ("organization_id", "module_id", "is_enabled", "is_available", "settings")
VALUES 
  ('00000000-0000-0000-0000-000000000001', 'dashboard', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'employees', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'attendance', true, true, '{"overtime": true, "wfh": true, "manualAttendance": true}'),
  ('00000000-0000-0000-0000-000000000001', 'timeoff', true, true, '{"halfDay": true, "negativeBalance": false}'),
  ('00000000-0000-0000-0000-000000000001', 'contracts', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'schedules', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'payroll', true, true, '{"attendanceSalary": true, "unpaidLeaveDeduction": true}'),
  ('00000000-0000-0000-0000-000000000001', 'reports', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'documents', true, true, '{}'),
  ('00000000-0000-0000-0000-000000000001', 'notifications', true, true, '{}')
ON CONFLICT ("organization_id", "module_id") DO NOTHING;
