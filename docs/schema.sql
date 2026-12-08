-- MyFinance — esquema PostgreSQL
-- Gerado a partir das migrations em 2026-12-08 (scripts/export-schema.js).
-- Fonte da verdade: src/migrations. Para criar o banco use "npm run db:migrate".

-- 20261208000001-create-users.js
CREATE TABLE IF NOT EXISTS "users" ("id"  SERIAL , "name" VARCHAR(120) NOT NULL, "email" VARCHAR(160) NOT NULL, "password" VARCHAR(100) NOT NULL, "phone" VARCHAR(20), "birth_date" DATE, "role" VARCHAR(10) NOT NULL DEFAULT 'user', "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE UNIQUE INDEX users_email_unique ON users (LOWER(email));
ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('user', 'admin'));
ALTER TABLE "users" ADD CONSTRAINT "users_status_check" CHECK ("status" IN ('active', 'inactive'));

-- 20261208000002-create-password-resets.js
CREATE TABLE IF NOT EXISTS "password_resets" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "token_hash" VARCHAR(64) NOT NULL UNIQUE, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "password_resets_user_id" ON "password_resets" ("user_id");

-- 20261208000003-create-accounts.js
CREATE TABLE IF NOT EXISTS "accounts" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "name" VARCHAR(80) NOT NULL, "type" VARCHAR(20) NOT NULL, "institution" VARCHAR(80), "initial_balance" DECIMAL(14,2) NOT NULL DEFAULT 0, "color" VARCHAR(9), "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "accounts_user_id_status" ON "accounts" ("user_id", "status");
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_type_check" CHECK ("type" IN ('checking', 'savings', 'wallet', 'digital', 'cash', 'investment', 'other'));
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_status_check" CHECK ("status" IN ('active', 'inactive'));

-- 20261208000004-create-categories.js
CREATE TABLE IF NOT EXISTS "categories" ("id"  SERIAL , "user_id" INTEGER REFERENCES "users" ("id") ON DELETE CASCADE, "name" VARCHAR(60) NOT NULL, "type" VARCHAR(10) NOT NULL, "color" VARCHAR(9) NOT NULL DEFAULT '#7C3AED', "icon" VARCHAR(40) NOT NULL DEFAULT 'tag', "is_default" BOOLEAN NOT NULL DEFAULT false, "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "categories_user_id_type" ON "categories" ("user_id", "type");
ALTER TABLE "categories" ADD CONSTRAINT "categories_type_check" CHECK ("type" IN ('income', 'expense'));
ALTER TABLE "categories" ADD CONSTRAINT "categories_status_check" CHECK ("status" IN ('active', 'inactive'));
CREATE UNIQUE INDEX categories_name_unique ON categories (COALESCE(user_id, 0), type, LOWER(name));

-- 20261208000005-create-transfers.js
CREATE TABLE IF NOT EXISTS "transfers" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "source_account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "destination_account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "amount" DECIMAL(14,2) NOT NULL, "transfer_date" DATE NOT NULL, "description" VARCHAR(160), "reference" VARCHAR(20) NOT NULL UNIQUE, "status" VARCHAR(10) NOT NULL DEFAULT 'completed', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "transfers_user_id_transfer_date" ON "transfers" ("user_id", "transfer_date");
ALTER TABLE transfers ADD CONSTRAINT transfers_amount_positive CHECK (amount > 0);
ALTER TABLE transfers ADD CONSTRAINT transfers_distinct_accounts CHECK (source_account_id <> destination_account_id);
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_status_check" CHECK ("status" IN ('completed', 'cancelled'));

-- 20261208000006-create-transactions.js
CREATE TABLE IF NOT EXISTS "transactions" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "category_id" INTEGER NOT NULL REFERENCES "categories" ("id") ON DELETE NO ACTION, "type" VARCHAR(10) NOT NULL, "description" VARCHAR(160) NOT NULL, "amount" DECIMAL(14,2) NOT NULL, "competence_date" DATE NOT NULL, "due_date" DATE, "payment_date" DATE, "status" VARCHAR(10) NOT NULL DEFAULT 'pending', "notes" TEXT, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "transactions_user_id_type_competence_date" ON "transactions" ("user_id", "type", "competence_date");
CREATE INDEX "transactions_user_id_status_due_date" ON "transactions" ("user_id", "status", "due_date");
CREATE INDEX "transactions_user_id_payment_date" ON "transactions" ("user_id", "payment_date");
CREATE INDEX "transactions_account_id" ON "transactions" ("account_id");
CREATE INDEX "transactions_category_id" ON "transactions" ("category_id");
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('income','expense'));
ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('pending','paid','received','cancelled'));
ALTER TABLE transactions ADD CONSTRAINT transactions_amount_positive CHECK (amount > 0);
ALTER TABLE transactions ADD CONSTRAINT transactions_status_by_type CHECK ((type = 'income' AND status <> 'paid') OR (type = 'expense' AND status <> 'received'));
ALTER TABLE transactions ADD CONSTRAINT transactions_payment_date_required CHECK (status NOT IN ('paid','received') OR payment_date IS NOT NULL);

-- 20261208000007-create-financial-movements.js
CREATE TABLE IF NOT EXISTS "financial_movements" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "transaction_id" INTEGER REFERENCES "transactions" ("id") ON DELETE NO ACTION, "transfer_id" INTEGER REFERENCES "transfers" ("id") ON DELETE NO ACTION, "type" VARCHAR(3) NOT NULL, "kind" VARCHAR(10) NOT NULL DEFAULT 'origin', "amount" DECIMAL(14,2) NOT NULL, "movement_date" DATE NOT NULL, "description" VARCHAR(160), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "financial_movements_account_id_movement_date" ON "financial_movements" ("account_id", "movement_date");
CREATE INDEX "financial_movements_user_id_movement_date" ON "financial_movements" ("user_id", "movement_date");
ALTER TABLE financial_movements ADD CONSTRAINT movements_type_check CHECK (type IN ('in','out'));
ALTER TABLE financial_movements ADD CONSTRAINT movements_kind_check CHECK (kind IN ('origin','reversal'));
ALTER TABLE financial_movements ADD CONSTRAINT movements_amount_positive CHECK (amount > 0);
ALTER TABLE financial_movements ADD CONSTRAINT movements_single_source CHECK (NOT (transaction_id IS NOT NULL AND transfer_id IS NOT NULL));
CREATE UNIQUE INDEX movements_transaction_unique ON financial_movements (transaction_id, kind) WHERE transaction_id IS NOT NULL;
CREATE UNIQUE INDEX movements_transfer_unique ON financial_movements (transfer_id, type, kind) WHERE transfer_id IS NOT NULL;

-- 20261208000008-create-financial-goals.js
CREATE TABLE IF NOT EXISTS "financial_goals" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "name" VARCHAR(100) NOT NULL, "description" TEXT, "target_amount" DECIMAL(14,2) NOT NULL, "start_date" DATE NOT NULL, "deadline" DATE, "color" VARCHAR(9), "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "financial_goals_user_id_status" ON "financial_goals" ("user_id", "status");
ALTER TABLE financial_goals ADD CONSTRAINT goals_target_positive CHECK (target_amount > 0);
ALTER TABLE "financial_goals" ADD CONSTRAINT "goals_status_check" CHECK ("status" IN ('active', 'completed', 'archived'));
CREATE TABLE IF NOT EXISTS "goal_contributions" ("id"  SERIAL , "goal_id" INTEGER NOT NULL REFERENCES "financial_goals" ("id") ON DELETE CASCADE, "type" VARCHAR(10) NOT NULL, "amount" DECIMAL(14,2) NOT NULL, "movement_date" DATE NOT NULL, "description" VARCHAR(160), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "goal_contributions_goal_id_movement_date" ON "goal_contributions" ("goal_id", "movement_date");
ALTER TABLE goal_contributions ADD CONSTRAINT contributions_amount_positive CHECK (amount > 0);
ALTER TABLE "goal_contributions" ADD CONSTRAINT "contributions_type_check" CHECK ("type" IN ('deposit', 'withdraw'));

-- 20261208000009-create-budgets.js
CREATE TABLE IF NOT EXISTS "budgets" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "month" SMALLINT NOT NULL, "year" SMALLINT NOT NULL, "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_period_unique" UNIQUE ("user_id", "year", "month");
ALTER TABLE budgets ADD CONSTRAINT budgets_month_range CHECK (month BETWEEN 1 AND 12);
CREATE TABLE IF NOT EXISTS "budget_categories" ("id"  SERIAL , "budget_id" INTEGER NOT NULL REFERENCES "budgets" ("id") ON DELETE CASCADE, "category_id" INTEGER NOT NULL REFERENCES "categories" ("id") ON DELETE NO ACTION, "limit_amount" DECIMAL(14,2) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_unique" UNIQUE ("budget_id", "category_id");
ALTER TABLE budget_categories ADD CONSTRAINT budget_limit_positive CHECK (limit_amount > 0);

-- 20261208000010-create-credit-cards.js
CREATE TABLE IF NOT EXISTS "credit_cards" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "name" VARCHAR(80) NOT NULL, "institution" VARCHAR(80), "brand" VARCHAR(20), "last_digits" VARCHAR(4), "credit_limit" DECIMAL(14,2) NOT NULL, "closing_day" SMALLINT NOT NULL, "due_day" SMALLINT NOT NULL, "color" VARCHAR(9), "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "credit_cards_user_id_status" ON "credit_cards" ("user_id", "status");
ALTER TABLE credit_cards ADD CONSTRAINT cards_limit_positive CHECK (credit_limit > 0);
ALTER TABLE credit_cards ADD CONSTRAINT cards_closing_day_range CHECK (closing_day BETWEEN 1 AND 31);
ALTER TABLE credit_cards ADD CONSTRAINT cards_due_day_range CHECK (due_day BETWEEN 1 AND 31);
ALTER TABLE credit_cards ADD CONSTRAINT cards_status_check CHECK (status IN ('active','inactive'));
ALTER TABLE credit_cards ADD CONSTRAINT cards_last_digits_check CHECK (last_digits IS NULL OR last_digits ~ '^[0-9]{4}$');
CREATE TABLE IF NOT EXISTS "invoices" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "credit_card_id" INTEGER NOT NULL REFERENCES "credit_cards" ("id") ON DELETE CASCADE, "reference_month" SMALLINT NOT NULL, "reference_year" SMALLINT NOT NULL, "closing_date" DATE NOT NULL, "due_date" DATE NOT NULL, "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0, "status" VARCHAR(10) NOT NULL DEFAULT 'open', "paid_at" DATE, "payment_account_id" INTEGER REFERENCES "accounts" ("id") ON DELETE NO ACTION, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_period_unique" UNIQUE ("credit_card_id", "reference_year", "reference_month");
CREATE INDEX "invoices_user_id_due_date" ON "invoices" ("user_id", "due_date");
ALTER TABLE invoices ADD CONSTRAINT invoices_month_range CHECK (reference_month BETWEEN 1 AND 12);
ALTER TABLE invoices ADD CONSTRAINT invoices_status_check CHECK (status IN ('open','paid'));
ALTER TABLE invoices ADD CONSTRAINT invoices_paid_requires_date CHECK (status <> 'paid' OR paid_at IS NOT NULL);
CREATE TABLE IF NOT EXISTS "purchases" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "credit_card_id" INTEGER NOT NULL REFERENCES "credit_cards" ("id") ON DELETE CASCADE, "category_id" INTEGER NOT NULL REFERENCES "categories" ("id") ON DELETE NO ACTION, "description" VARCHAR(160) NOT NULL, "total_amount" DECIMAL(14,2) NOT NULL, "purchase_date" DATE NOT NULL, "installments_count" SMALLINT NOT NULL DEFAULT 1, "notes" TEXT, "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "purchases_user_id_purchase_date" ON "purchases" ("user_id", "purchase_date");
CREATE INDEX "purchases_credit_card_id" ON "purchases" ("credit_card_id");
ALTER TABLE purchases ADD CONSTRAINT purchases_total_positive CHECK (total_amount > 0);
ALTER TABLE purchases ADD CONSTRAINT purchases_installments_range CHECK (installments_count BETWEEN 1 AND 72);
ALTER TABLE purchases ADD CONSTRAINT purchases_status_check CHECK (status IN ('active','cancelled'));
CREATE TABLE IF NOT EXISTS "installments" ("id"  SERIAL , "purchase_id" INTEGER NOT NULL REFERENCES "purchases" ("id") ON DELETE CASCADE, "invoice_id" INTEGER NOT NULL REFERENCES "invoices" ("id") ON DELETE NO ACTION, "installment_number" SMALLINT NOT NULL, "amount" DECIMAL(14,2) NOT NULL, "due_date" DATE NOT NULL, "status" VARCHAR(10) NOT NULL DEFAULT 'pending', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
ALTER TABLE "installments" ADD CONSTRAINT "installments_number_unique" UNIQUE ("purchase_id", "installment_number");
CREATE INDEX "installments_invoice_id_status" ON "installments" ("invoice_id", "status");
ALTER TABLE installments ADD CONSTRAINT installments_amount_positive CHECK (amount > 0);
ALTER TABLE installments ADD CONSTRAINT installments_status_check CHECK (status IN ('pending','paid','cancelled'));
ALTER TABLE "public"."financial_movements" ADD COLUMN "invoice_id" INTEGER REFERENCES "invoices" ("id") ON DELETE NO ACTION;
ALTER TABLE financial_movements DROP CONSTRAINT movements_single_source;
ALTER TABLE financial_movements ADD CONSTRAINT movements_single_source CHECK (
      (CASE WHEN transaction_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN transfer_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN invoice_id IS NOT NULL THEN 1 ELSE 0 END) <= 1);
CREATE UNIQUE INDEX movements_invoice_unique ON financial_movements (invoice_id, kind) WHERE invoice_id IS NOT NULL;

-- 20261208000011-create-recurring-expenses.js
CREATE TABLE IF NOT EXISTS "recurring_expenses" ("id"  SERIAL , "user_id" INTEGER NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE, "account_id" INTEGER NOT NULL REFERENCES "accounts" ("id") ON DELETE NO ACTION, "category_id" INTEGER NOT NULL REFERENCES "categories" ("id") ON DELETE NO ACTION, "description" VARCHAR(160) NOT NULL, "amount" DECIMAL(14,2) NOT NULL, "frequency" VARCHAR(12) NOT NULL, "start_date" DATE NOT NULL, "end_date" DATE, "due_day" SMALLINT, "next_occurrence" DATE, "status" VARCHAR(10) NOT NULL DEFAULT 'active', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(), PRIMARY KEY ("id"));
CREATE INDEX "recurring_expenses_status_next_occurrence" ON "recurring_expenses" ("status", "next_occurrence");
CREATE INDEX "recurring_expenses_user_id" ON "recurring_expenses" ("user_id");
ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_amount_positive CHECK (amount > 0);
ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_frequency_check CHECK (frequency IN ('weekly','monthly','bimonthly','quarterly','semiannual','annual'));
ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_status_check CHECK (status IN ('active','paused','ended'));
ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_due_day_range CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31);
ALTER TABLE recurring_expenses ADD CONSTRAINT recurrences_dates_check CHECK (end_date IS NULL OR end_date >= start_date);
ALTER TABLE "public"."transactions" ADD COLUMN "recurrence_id" INTEGER REFERENCES "recurring_expenses" ("id") ON DELETE SET NULL;
CREATE UNIQUE INDEX transactions_recurrence_unique ON transactions (recurrence_id, competence_date) WHERE recurrence_id IS NOT NULL;

-- 20261208000012-create-expense-entries-view.js
CREATE VIEW expense_entries AS
  SELECT
    'transaction'::text      AS source,
    t.id                     AS source_id,
    t.user_id,
    t.category_id,
    t.account_id,
    NULL::integer            AS credit_card_id,
    t.description,
    t.amount,
    t.competence_date,
    t.due_date,
    t.payment_date,
    t.status
  FROM transactions t
  WHERE t.type = 'expense'
UNION ALL
  SELECT
    'card'::text,
    i.id,
    p.user_id,
    p.category_id,
    c.account_id,
    p.credit_card_id,
    CASE WHEN p.installments_count > 1
         THEN p.description || ' (' || i.installment_number || '/' || p.installments_count || ')'
         ELSE p.description END,
    i.amount,
    inv.due_date,
    inv.due_date,
    inv.paid_at,
    i.status
  FROM installments i
  JOIN purchases p     ON p.id = i.purchase_id
  JOIN invoices inv    ON inv.id = i.invoice_id
  JOIN credit_cards c  ON c.id = p.credit_card_id;
