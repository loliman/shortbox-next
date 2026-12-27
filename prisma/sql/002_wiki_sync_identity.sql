-- Migration: Add MediaWiki/Fandom sync identity fields to series and issue
-- Safe to run manually on remote PostgreSQL databases.

ALTER TABLE "shortbox"."series"
    ADD COLUMN IF NOT EXISTS "wiki_page_id" BIGINT,
    ADD COLUMN IF NOT EXISTS "wiki_title" VARCHAR(500),
    ADD COLUMN IF NOT EXISTS "wiki_rev_id" BIGINT,
    ADD COLUMN IF NOT EXISTS "wiki_checked_at" TIMESTAMPTZ(6);

ALTER TABLE "shortbox"."issue"
    ADD COLUMN IF NOT EXISTS "wiki_page_id" BIGINT,
    ADD COLUMN IF NOT EXISTS "wiki_title" VARCHAR(500),
    ADD COLUMN IF NOT EXISTS "wiki_rev_id" BIGINT,
    ADD COLUMN IF NOT EXISTS "wiki_checked_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "idx_series_wiki_page_id"
    ON "shortbox"."series"("wiki_page_id");

CREATE INDEX IF NOT EXISTS "idx_issue_wiki_page_id"
    ON "shortbox"."issue"("wiki_page_id");
