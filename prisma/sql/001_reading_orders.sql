-- Migration: Add ReadingOrder and ReadingOrderEntry tables in schema shortbox
-- Safe to run manually on remote PostgreSQL databases.

CREATE TABLE IF NOT EXISTS "shortbox"."reading_order" (
    "id" BIGSERIAL NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "source" VARCHAR(100) NOT NULL DEFAULT '',
    "source_url" VARCHAR(500),
    "fk_arc" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shortbox"."reading_order_entry" (
    "id" BIGSERIAL NOT NULL,
    "fk_reading_order" BIGINT NOT NULL,
    "fk_issue" BIGINT NOT NULL,
    "fk_story" BIGINT,
    "position" INTEGER NOT NULL,
    "note" VARCHAR(255) NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_order_entry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "reading_order_slug_key"
    ON "shortbox"."reading_order"("slug");

CREATE INDEX IF NOT EXISTS "idx_reading_order_fk_arc"
    ON "shortbox"."reading_order"("fk_arc");

CREATE INDEX IF NOT EXISTS "idx_reading_order_entry_order_pos"
    ON "shortbox"."reading_order_entry"("fk_reading_order", "position");

CREATE INDEX IF NOT EXISTS "idx_reading_order_entry_fk_issue"
    ON "shortbox"."reading_order_entry"("fk_issue");

CREATE INDEX IF NOT EXISTS "idx_reading_order_entry_fk_story"
    ON "shortbox"."reading_order_entry"("fk_story");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'reading_order_fk_arc_fkey'
    ) THEN
        ALTER TABLE "shortbox"."reading_order"
            ADD CONSTRAINT "reading_order_fk_arc_fkey"
            FOREIGN KEY ("fk_arc") REFERENCES "shortbox"."arc"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'reading_order_entry_fk_reading_order_fkey'
    ) THEN
        ALTER TABLE "shortbox"."reading_order_entry"
            ADD CONSTRAINT "reading_order_entry_fk_reading_order_fkey"
            FOREIGN KEY ("fk_reading_order") REFERENCES "shortbox"."reading_order"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'reading_order_entry_fk_issue_fkey'
    ) THEN
        ALTER TABLE "shortbox"."reading_order_entry"
            ADD CONSTRAINT "reading_order_entry_fk_issue_fkey"
            FOREIGN KEY ("fk_issue") REFERENCES "shortbox"."issue"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'reading_order_entry_fk_story_fkey'
    ) THEN
        ALTER TABLE "shortbox"."reading_order_entry"
            ADD CONSTRAINT "reading_order_entry_fk_story_fkey"
            FOREIGN KEY ("fk_story") REFERENCES "shortbox"."story"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION;
    END IF;
END $$;
