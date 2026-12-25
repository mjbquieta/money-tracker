-- CreateEnum
CREATE TYPE "FeatureRequestStatus" AS ENUM ('REQUESTED', 'PLANNED', 'IN_PROGRESS', 'SHIPPED');

-- CreateEnum
CREATE TYPE "FeatureRequestArea" AS ENUM ('CORE', 'BUDGETS', 'ANALYTICS', 'RECURRING', 'MOBILE', 'OTHER');

-- CreateTable
CREATE TABLE "feature_requests" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "FeatureRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "area" "FeatureRequestArea" NOT NULL DEFAULT 'CORE',
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "feature_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feature_votes" (
    "id" TEXT NOT NULL,
    "feature_request_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feature_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feature_requests_status_deleted_at_idx" ON "feature_requests"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "feature_requests_created_at_idx" ON "feature_requests"("created_at");

-- CreateIndex
CREATE INDEX "feature_votes_user_id_idx" ON "feature_votes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "feature_votes_feature_request_id_user_id_key" ON "feature_votes"("feature_request_id", "user_id");

-- AddForeignKey
ALTER TABLE "feature_requests" ADD CONSTRAINT "feature_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_votes" ADD CONSTRAINT "feature_votes_feature_request_id_fkey" FOREIGN KEY ("feature_request_id") REFERENCES "feature_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feature_votes" ADD CONSTRAINT "feature_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed initial Prospera roadmap milestones (idempotent)
INSERT INTO "feature_requests" ("id", "title", "description", "status", "area", "user_id", "created_at", "updated_at")
VALUES
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000001',
        'Continuous Cashflow & Obsidian Bento UI',
        'Unified Overview dashboard with continuous cashflow tracking, crisp Obsidian Bento cards, tabular numbers, and seamless dark and light mode support.',
        'SHIPPED',
        'CORE',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000002',
        'Automatic Recurring Transactions',
        'Schedule daily, weekly, biweekly, monthly, or yearly recurring income and expenses that automatically materialize on their due dates.',
        'SHIPPED',
        'RECURRING',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000003',
        'Subcategories & Category Drilldown',
        'Organize spending with hierarchical parent and child categories and drill down into subcategory totals across budgets and analytics.',
        'SHIPPED',
        'ANALYTICS',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000004',
        'Bank CSV Format Presets',
        'One-click import column mappings for popular banks and card statements so monthly CSV imports take seconds without manual remapping.',
        'PLANNED',
        'CORE',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000005',
        'Scheduled Monthly PDF & CSV Digest',
        'Receive an automated end-of-month financial summary with category breakdowns, budget adherence, and downloadable CSV and PDF exports.',
        'PLANNED',
        'ANALYTICS',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '0f6d2c1e-8b4a-4f3a-9d11-000000000006',
        'Offline-First Mobile Entry Queue',
        'Log expenses instantly on flaky connections with an offline local queue that syncs automatically as soon as connectivity returns.',
        'PLANNED',
        'MOBILE',
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
ON CONFLICT ("id") DO NOTHING;
