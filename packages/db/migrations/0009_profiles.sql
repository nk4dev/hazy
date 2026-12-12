CREATE TABLE IF NOT EXISTS "profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(100) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "profiles_user_name_unique" UNIQUE("user_id", "name")
);
CREATE INDEX IF NOT EXISTS "profiles_user_id_idx" ON "profiles" ("user_id");

-- Ensure every existing user has a "private" profile
INSERT INTO "profiles" ("user_id", "name")
SELECT "id", 'private'
FROM "users"
ON CONFLICT ("user_id", "name") DO NOTHING;

-- saved_urls: add profile_id, backfill to each user's "private" profile, enforce NOT NULL & new unique
ALTER TABLE "saved_urls" ADD COLUMN IF NOT EXISTS "profile_id" uuid REFERENCES "profiles"("id") ON DELETE CASCADE;
UPDATE "saved_urls" s
SET "profile_id" = p."id"
FROM "profiles" p
WHERE p."user_id" = s."user_id" AND p."name" = 'private' AND s."profile_id" IS NULL;
ALTER TABLE "saved_urls" ALTER COLUMN "profile_id" SET NOT NULL;
ALTER TABLE "saved_urls" DROP CONSTRAINT IF EXISTS "saved_urls_user_normalized_unique";
ALTER TABLE "saved_urls" ADD CONSTRAINT "saved_urls_profile_normalized_unique" UNIQUE("profile_id", "normalized_url");
CREATE INDEX IF NOT EXISTS "saved_urls_profile_id_idx" ON "saved_urls" ("profile_id");

-- collections: add profile_id & backfill
ALTER TABLE "collections" ADD COLUMN IF NOT EXISTS "profile_id" uuid REFERENCES "profiles"("id") ON DELETE CASCADE;
UPDATE "collections" c
SET "profile_id" = p."id"
FROM "profiles" p
WHERE p."user_id" = c."user_id" AND p."name" = 'private' AND c."profile_id" IS NULL;
ALTER TABLE "collections" ALTER COLUMN "profile_id" SET NOT NULL;
CREATE INDEX IF NOT EXISTS "collections_profile_id_idx" ON "collections" ("profile_id");

-- ask_threads: add profile_id & backfill
ALTER TABLE "ask_threads" ADD COLUMN IF NOT EXISTS "profile_id" uuid REFERENCES "profiles"("id") ON DELETE CASCADE;
UPDATE "ask_threads" a
SET "profile_id" = p."id"
FROM "profiles" p
WHERE p."user_id" = a."user_id" AND p."name" = 'private' AND a."profile_id" IS NULL;
ALTER TABLE "ask_threads" ALTER COLUMN "profile_id" SET NOT NULL;
CREATE INDEX IF NOT EXISTS "ask_threads_profile_id_idx" ON "ask_threads" ("profile_id");
