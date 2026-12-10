-- Custom SQL migration file, put your code below! --
-- Phase 2c (docs/how-fit-are-you/plans/phase-2c-athlete-data.md, D-071, D-072): copy the retired opt-in
-- import contributions into the athlete tables. Each contribution_id becomes its own athlete with one
-- 'import' source. Additive only: nothing is dropped, altered or renamed; the old tables are dropped by a
-- later migration once production is verified.
--
-- Safe to run twice: only contributions with no athlete row yet are copied, so a second run copies nothing,
-- and an athlete deleted since (deleting an athlete also deletes its contribution rows) is never brought back.
--
-- What maps where:
--   athlete: sex and age group as stored; age and exact bodyweight are unknown (only a band was kept), so
--            they're NULL; units from the band ('kg' for a kg band); consent_version records the old opt-in.
--   source:  model and library versions; the window spans the points' months.
--   evidence: every derived point, kind unchanged, provenance 'logged', quality 'derived' (a scorer output,
--            not an input); evidence_count isn't kept.
WITH new_athletes AS (
  INSERT INTO "fitness_athletes" ("athlete_id", "sex", "age_group", "age", "bodyweight_lb", "units", "consent_version", "consented_at", "created_at", "updated_at", "last_active_at")
  SELECT c."contribution_id", c."sex", c."age_group", NULL, NULL,
         CASE WHEN c."bodyweight_band" LIKE '%kg' THEN 'kg' ELSE 'lb' END,
         'legacy-d018-import-sharing', c."created_at", c."created_at", c."updated_at", c."updated_at"
  FROM "fitness_profile_contributions" c
  WHERE NOT EXISTS (SELECT 1 FROM "fitness_athletes" a WHERE a."athlete_id" = c."contribution_id")
  ON CONFLICT ("athlete_id") DO NOTHING
  RETURNING "athlete_id"
), new_sources AS (
  INSERT INTO "fitness_athlete_sources" ("athlete_id", "kind", "generator", "schema_version", "model_version", "library_version", "window_start", "window_end", "created_at", "updated_at")
  SELECT c."contribution_id", 'import', NULL, NULL, c."model_version", c."library_version",
         (SELECT min(p."month") FROM "fitness_profile_contribution_points" p WHERE p."contribution_id" = c."contribution_id"),
         (SELECT max(p."month") FROM "fitness_profile_contribution_points" p WHERE p."contribution_id" = c."contribution_id"),
         c."created_at", c."updated_at"
  FROM "fitness_profile_contributions" c
  JOIN new_athletes n ON n."athlete_id" = c."contribution_id"
  ON CONFLICT ("athlete_id", "kind") DO NOTHING
  RETURNING "id", "athlete_id"
)
INSERT INTO "fitness_athlete_evidence" ("source_id", "athlete_id", "kind", "key", "step_id", "value", "unit", "reps", "division", "month", "confidence", "provenance", "quality", "flags")
SELECT s."id", p."contribution_id", p."kind", p."key", p."step_id", p."value",
       CASE p."kind" WHEN 'movement_level' THEN 'difficulty' WHEN 'lift_e1rm' THEN 'lb' WHEN 'open_score' THEN 'reps' ELSE NULL END,
       NULL, p."division", p."month", p."confidence", 'logged', 'derived', '{}'::jsonb
FROM "fitness_profile_contribution_points" p
JOIN new_sources s ON s."athlete_id" = p."contribution_id";
