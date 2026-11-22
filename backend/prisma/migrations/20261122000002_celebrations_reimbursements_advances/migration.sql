-- AlterTable
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "celebration_opt_out" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "wedding_anniversary" DATE;

-- CreateTable
CREATE TABLE IF NOT EXISTS "event_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "category" VARCHAR(40) NOT NULL DEFAULT 'CELEBRATION',
    "description" TEXT,
    "default_timing_days" INTEGER NOT NULL DEFAULT 0,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "celebration_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "event_type_code" VARCHAR(50) NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "timing_days" INTEGER NOT NULL DEFAULT 0,
    "notify_employee" BOOLEAN NOT NULL DEFAULT true,
    "notify_all" BOOLEAN NOT NULL DEFAULT true,
    "notify_department" BOOLEAN NOT NULL DEFAULT false,
    "notify_manager" BOOLEAN NOT NULL DEFAULT true,
    "notify_hr" BOOLEAN NOT NULL DEFAULT true,
    "visibility" VARCHAR(30) NOT NULL DEFAULT 'PUBLIC',
    "message_template" TEXT,
    "channel" VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "celebration_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "employee_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "event_type_code" VARCHAR(50) NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "event_date" DATE NOT NULL,
    "is_recurring" BOOLEAN NOT NULL DEFAULT true,
    "visibility" VARCHAR(30) NOT NULL DEFAULT 'PUBLIC',
    "opt_out" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "celebration_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "event_key" VARCHAR(120) NOT NULL,
    "event_date" DATE NOT NULL,
    "recipient_id" UUID NOT NULL,
    "channel" VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    "sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" VARCHAR(20) NOT NULL DEFAULT 'SENT',

    CONSTRAINT "celebration_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "reimbursement_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "max_limit" DECIMAL(12,2),
    "receipt_required" BOOLEAN NOT NULL DEFAULT false,
    "receipt_min_amount" DECIMAL(12,2) DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reimbursement_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "reimbursement_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "max_amount_per_claim" DECIMAL(12,2),
    "monthly_limit_per_employee" DECIMAL(12,2),
    "yearly_limit_per_employee" DECIMAL(12,2),
    "receipt_threshold" DECIMAL(12,2) DEFAULT 0,
    "require_manager_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_finance_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_strict_limit" BOOLEAN NOT NULL DEFAULT true,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reimbursement_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "reimbursement_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "claim_number" VARCHAR(40) NOT NULL,
    "employee_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "expense_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "project" VARCHAR(100),
    "client" VARCHAR(100),
    "payment_method" VARCHAR(50),
    "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    "receipt_url" TEXT,
    "receipt_name" VARCHAR(255),
    "receipt_size" INTEGER,
    "manager_id" UUID,
    "manager_approved_at" TIMESTAMPTZ(6),
    "manager_notes" TEXT,
    "finance_id" UUID,
    "finance_approved_at" TIMESTAMPTZ(6),
    "finance_notes" TEXT,
    "rejected_by_id" UUID,
    "rejected_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "paid_at" TIMESTAMPTZ(6),
    "payment_reference" VARCHAR(100),
    "payment_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reimbursement_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "reimbursement_audits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "claim_id" UUID NOT NULL,
    "user_id" UUID,
    "action" VARCHAR(50) NOT NULL,
    "previous_status" VARCHAR(30),
    "new_status" VARCHAR(30),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reimbursement_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "advance_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "max_amount" DECIMAL(12,2),
    "max_installments" INTEGER DEFAULT 12,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advance_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "advance_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "max_advance_amount" DECIMAL(12,2),
    "max_installment_months" INTEGER NOT NULL DEFAULT 12,
    "require_manager_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_finance_approval" BOOLEAN NOT NULL DEFAULT true,
    "allow_payroll_deduction" BOOLEAN NOT NULL DEFAULT true,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advance_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "employee_advances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "advance_number" VARCHAR(40) NOT NULL,
    "employee_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "requested_amount" DECIMAL(12,2) NOT NULL,
    "approved_amount" DECIMAL(12,2),
    "disbursed_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "repaid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "outstanding_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "installment_count" INTEGER NOT NULL DEFAULT 1,
    "installment_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "repayment_method" VARCHAR(50) NOT NULL DEFAULT 'SALARY_DEDUCTION',
    "repayment_start_date" DATE,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    "manager_id" UUID,
    "manager_approved_at" TIMESTAMPTZ(6),
    "manager_notes" TEXT,
    "finance_id" UUID,
    "finance_approved_at" TIMESTAMPTZ(6),
    "finance_notes" TEXT,
    "rejected_by_id" UUID,
    "rejected_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "disbursed_at" TIMESTAMPTZ(6),
    "disbursed_by_id" UUID,
    "disbursement_reference" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_advances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "advance_repayment_schedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "advance_id" UUID NOT NULL,
    "installment_number" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "scheduled_amount" DECIMAL(12,2) NOT NULL,
    "repaid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "payrun_id" UUID,
    "deducted_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advance_repayment_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "advance_audits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "advance_id" UUID NOT NULL,
    "user_id" UUID,
    "action" VARCHAR(50) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advance_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "event_types_organization_id_code_key" ON "event_types"("organization_id", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "celebration_settings_organization_id_event_type_code_key" ON "celebration_settings"("organization_id", "event_type_code");
CREATE INDEX IF NOT EXISTS "employee_events_organization_id_event_date_idx" ON "employee_events"("organization_id", "event_date");
CREATE INDEX IF NOT EXISTS "employee_events_employee_id_idx" ON "employee_events"("employee_id");
CREATE UNIQUE INDEX IF NOT EXISTS "celebration_logs_organization_id_event_key_recipient_id_key" ON "celebration_logs"("organization_id", "event_key", "recipient_id");

CREATE UNIQUE INDEX IF NOT EXISTS "reimbursement_categories_organization_id_code_key" ON "reimbursement_categories"("organization_id", "code");
CREATE INDEX IF NOT EXISTS "reimbursement_claims_organization_id_status_idx" ON "reimbursement_claims"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "reimbursement_claims_employee_id_idx" ON "reimbursement_claims"("employee_id");

CREATE UNIQUE INDEX IF NOT EXISTS "advance_types_organization_id_code_key" ON "advance_types"("organization_id", "code");
CREATE INDEX IF NOT EXISTS "employee_advances_organization_id_status_idx" ON "employee_advances"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "employee_advances_employee_id_idx" ON "employee_advances"("employee_id");
CREATE INDEX IF NOT EXISTS "advance_repayment_schedules_advance_id_due_date_idx" ON "advance_repayment_schedules"("advance_id", "due_date");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_types_organization_id_fkey') THEN
    ALTER TABLE "event_types" ADD CONSTRAINT "event_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'celebration_settings_organization_id_fkey') THEN
    ALTER TABLE "celebration_settings" ADD CONSTRAINT "celebration_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_events_organization_id_fkey') THEN
    ALTER TABLE "employee_events" ADD CONSTRAINT "employee_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_events_employee_id_fkey') THEN
    ALTER TABLE "employee_events" ADD CONSTRAINT "employee_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'celebration_logs_organization_id_fkey') THEN
    ALTER TABLE "celebration_logs" ADD CONSTRAINT "celebration_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_categories_organization_id_fkey') THEN
    ALTER TABLE "reimbursement_categories" ADD CONSTRAINT "reimbursement_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_policies_organization_id_fkey') THEN
    ALTER TABLE "reimbursement_policies" ADD CONSTRAINT "reimbursement_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_claims_organization_id_fkey') THEN
    ALTER TABLE "reimbursement_claims" ADD CONSTRAINT "reimbursement_claims_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_claims_employee_id_fkey') THEN
    ALTER TABLE "reimbursement_claims" ADD CONSTRAINT "reimbursement_claims_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_claims_category_id_fkey') THEN
    ALTER TABLE "reimbursement_claims" ADD CONSTRAINT "reimbursement_claims_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "reimbursement_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reimbursement_audits_claim_id_fkey') THEN
    ALTER TABLE "reimbursement_audits" ADD CONSTRAINT "reimbursement_audits_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "reimbursement_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advance_types_organization_id_fkey') THEN
    ALTER TABLE "advance_types" ADD CONSTRAINT "advance_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advance_policies_organization_id_fkey') THEN
    ALTER TABLE "advance_policies" ADD CONSTRAINT "advance_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_advances_organization_id_fkey') THEN
    ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_advances_employee_id_fkey') THEN
    ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_advances_type_id_fkey') THEN
    ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "advance_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advance_repayment_schedules_advance_id_fkey') THEN
    ALTER TABLE "advance_repayment_schedules" ADD CONSTRAINT "advance_repayment_schedules_advance_id_fkey" FOREIGN KEY ("advance_id") REFERENCES "employee_advances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advance_audits_advance_id_fkey') THEN
    ALTER TABLE "advance_audits" ADD CONSTRAINT "advance_audits_advance_id_fkey" FOREIGN KEY ("advance_id") REFERENCES "employee_advances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
