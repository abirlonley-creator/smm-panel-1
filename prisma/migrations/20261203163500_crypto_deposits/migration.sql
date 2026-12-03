-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CryptoInvoiceStatus" AS ENUM (
    'awaiting_payment',
    'confirming',
    'paid',
    'expired',
    'rejected',
    'review',
    'cancelled'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable: crypto_invoices
CREATE TABLE IF NOT EXISTS "crypto_invoices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" TEXT NOT NULL,
  "coin" TEXT NOT NULL,
  "network" TEXT NOT NULL,
  "base_amount" DECIMAL(18, 6) NOT NULL,
  "pay_amount" DECIMAL(18, 6) NOT NULL,
  "usd_to_inr_rate" DECIMAL(18, 4) NOT NULL,
  "credit_inr" DECIMAL(18, 2) NOT NULL,
  "address" TEXT NOT NULL,
  "memo" TEXT,
  "txid" TEXT,
  "binance_deposit_id" TEXT,
  "confirmations" INTEGER NOT NULL DEFAULT 0,
  "status" "CryptoInvoiceStatus" NOT NULL DEFAULT 'awaiting_payment',
  "failed_attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "last_checked_at" TIMESTAMP(3),
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "paid_at" TIMESTAMP(3),

  CONSTRAINT "crypto_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "crypto_invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "crypto_invoices_binance_deposit_id_key" ON "crypto_invoices"("binance_deposit_id");
CREATE INDEX IF NOT EXISTS "crypto_invoices_user_id_status_created_at_idx" ON "crypto_invoices"("user_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "crypto_invoices_status_expires_at_idx" ON "crypto_invoices"("status", "expires_at");

-- Partial UNIQUE index for open invoice pay_amount uniqueness per (coin, network)
CREATE UNIQUE INDEX IF NOT EXISTS "crypto_invoices_open_unique_amount"
  ON "crypto_invoices" ("coin", "network", "pay_amount")
  WHERE "status" IN ('awaiting_payment', 'confirming');

-- CreateTable: crypto_used_txids
CREATE TABLE IF NOT EXISTS "crypto_used_txids" (
  "network" TEXT NOT NULL,
  "txid" TEXT NOT NULL,
  "invoice_id" UUID NOT NULL,
  "user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "crypto_used_txids_pkey" PRIMARY KEY ("network", "txid"),
  CONSTRAINT "crypto_used_txids_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "crypto_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable: crypto_payment_attempts
CREATE TABLE IF NOT EXISTS "crypto_payment_attempts" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "invoice_id" UUID,
  "txid" TEXT NOT NULL,
  "ip" TEXT,
  "user_agent" TEXT,
  "result" TEXT NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "crypto_payment_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "crypto_payment_attempts_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "crypto_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "crypto_payment_attempts_user_id_created_at_idx" ON "crypto_payment_attempts"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "crypto_payment_attempts_ip_created_at_idx" ON "crypto_payment_attempts"("ip", "created_at");
CREATE INDEX IF NOT EXISTS "crypto_payment_attempts_invoice_id_created_at_idx" ON "crypto_payment_attempts"("invoice_id", "created_at");
