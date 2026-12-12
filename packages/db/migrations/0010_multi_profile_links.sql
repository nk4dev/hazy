-- Multi-profile assignment junction tables for saved_urls, collections, and ask_threads

CREATE TABLE IF NOT EXISTS "saved_url_profiles" (
  "saved_url_id" uuid NOT NULL REFERENCES "saved_urls"("id") ON DELETE CASCADE,
  "profile_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "saved_url_profiles_unique" UNIQUE("saved_url_id", "profile_id")
);
CREATE INDEX IF NOT EXISTS "saved_url_profiles_profile_id_idx" ON "saved_url_profiles" ("profile_id");

INSERT INTO "saved_url_profiles" ("saved_url_id", "profile_id")
SELECT "id", "profile_id" FROM "saved_urls"
ON CONFLICT ("saved_url_id", "profile_id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "collection_profiles" (
  "collection_id" uuid NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE,
  "profile_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "collection_profiles_unique" UNIQUE("collection_id", "profile_id")
);
CREATE INDEX IF NOT EXISTS "collection_profiles_profile_id_idx" ON "collection_profiles" ("profile_id");

INSERT INTO "collection_profiles" ("collection_id", "profile_id")
SELECT "id", "profile_id" FROM "collections"
ON CONFLICT ("collection_id", "profile_id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "ask_thread_profiles" (
  "ask_thread_id" uuid NOT NULL REFERENCES "ask_threads"("id") ON DELETE CASCADE,
  "profile_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ask_thread_profiles_unique" UNIQUE("ask_thread_id", "profile_id")
);
CREATE INDEX IF NOT EXISTS "ask_thread_profiles_profile_id_idx" ON "ask_thread_profiles" ("profile_id");

INSERT INTO "ask_thread_profiles" ("ask_thread_id", "profile_id")
SELECT "id", "profile_id" FROM "ask_threads"
ON CONFLICT ("ask_thread_id", "profile_id") DO NOTHING;
