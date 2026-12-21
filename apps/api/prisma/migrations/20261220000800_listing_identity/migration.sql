ALTER TABLE "Job" ADD COLUMN "listingKey" TEXT;

-- Preserve each existing record and its applications. Reserve each strong
-- identity on the eldest matching record so future imports do not duplicate it.
WITH urls AS (
  SELECT id, "userId", "createdAt",
    regexp_match(url, '^https://(?:job-)?boards\.greenhouse\.io/([a-z0-9_-]+)/jobs/([0-9]+)/?(?:[?#].*)?$', 'i') AS gh,
    regexp_match(url, '^https://(jobs\.(?:eu\.)?lever\.co)/([a-z0-9_-]+)/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:/apply)?/?(?:[?#].*)?$', 'i') AS lv
  FROM "Job"
),
keys AS (
  SELECT id, "userId", "createdAt", CASE
    WHEN gh IS NOT NULL THEN 'greenhouse:' || lower(gh[1]) || ':' || gh[2]
    WHEN lv IS NOT NULL THEN 'lever:' || lower(lv[1]) || ':' || lower(lv[2]) || ':' || lower(lv[3])
  END AS key
  FROM urls
),
ranked AS (
  SELECT id, key, row_number() OVER (PARTITION BY "userId", key ORDER BY "createdAt", id) AS rank
  FROM keys WHERE key IS NOT NULL
)
UPDATE "Job" SET "listingKey" = ranked.key FROM ranked
WHERE "Job".id = ranked.id AND ranked.rank = 1;

CREATE UNIQUE INDEX "Job_userId_listingKey_key" ON "Job"("userId", "listingKey");
