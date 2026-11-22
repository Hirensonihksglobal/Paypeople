-- Attendance Matrix, Leave Accrual Policies, Holidays and Leave Ledger
ALTER TYPE "AttendanceStatus" ADD VALUE IF NOT EXISTS 'HALF_DAY';
ALTER TYPE "AttendanceStatus" ADD VALUE IF NOT EXISTS 'WORK_FROM_HOME';
ALTER TYPE "AttendanceStatus" ADD VALUE IF NOT EXISTS 'ON_LEAVE';

CREATE TABLE IF NOT EXISTS "leave_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "name" VARCHAR(140) NOT NULL,
    "description" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "accrual_frequency" VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    "accrual_amount" DECIMAL(6, 2) NOT NULL DEFAULT 1.50,
    "annual_entitlement" DECIMAL(6, 2) DEFAULT 18.00,
    "accrual_timing" VARCHAR(40) NOT NULL DEFAULT 'BEGINNING_OF_PERIOD',
    "waiting_period_months" INTEGER NOT NULL DEFAULT 0,
    "waiting_period_days" INTEGER NOT NULL DEFAULT 0,
    "probation_eligible" BOOLEAN NOT NULL DEFAULT false,
    "prorated_first_period" BOOLEAN NOT NULL DEFAULT true,
    "carry_forward_allowed" BOOLEAN NOT NULL DEFAULT true,
    "max_carry_forward" DECIMAL(6, 2) NOT NULL DEFAULT 0,
    "carry_forward_expiry_months" INTEGER NOT NULL DEFAULT 12,
    "allow_negative_balance" BOOLEAN NOT NULL DEFAULT false,
    "max_balance" DECIMAL(6, 2),
    "rounding_rule" VARCHAR(20) NOT NULL DEFAULT 'NEAREST_HALF',
    "effective_date" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_policies_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "leave_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "leave_policies_org_active_idx" ON "leave_policies"("organization_id", "is_active");

CREATE TABLE IF NOT EXISTS "leave_ledgers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "employee_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "transaction_date" DATE NOT NULL,
    "transaction_type" VARCHAR(40) NOT NULL,
    "amount" DECIMAL(6, 2) NOT NULL,
    "balance_after" DECIMAL(6, 2) NOT NULL,
    "reference_id" VARCHAR(100),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_ledgers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "leave_ledgers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "leave_ledgers_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "leave_ledgers_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "time_off_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "leave_ledgers_emp_type_idx" ON "leave_ledgers"("employee_id", "type_id", "transaction_date");
CREATE INDEX IF NOT EXISTS "leave_ledgers_org_idx" ON "leave_ledgers"("organization_id");

CREATE TABLE IF NOT EXISTS "holidays" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "name" VARCHAR(140) NOT NULL,
    "holiday_date" DATE NOT NULL,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "holidays_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "holidays_org_date_idx" ON "holidays"("organization_id", "holiday_date");

ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "leave_policy_id" UUID;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employees_leave_policy_id_fkey') THEN
        ALTER TABLE "employees" ADD CONSTRAINT "employees_leave_policy_id_fkey" FOREIGN KEY ("leave_policy_id") REFERENCES "leave_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
