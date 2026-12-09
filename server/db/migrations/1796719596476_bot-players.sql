-- Up Migration
INSERT INTO public."Roles" ("Id", "Name") VALUES (18, 'Bot');
SELECT pg_catalog.setval('public."Roles_Id_seq"', 18, true);

ALTER TABLE public."Games" ADD COLUMN "HasBot" boolean DEFAULT false NOT NULL;

DROP MATERIALIZED VIEW public."DeckStats";

-- As in baseline.sql, but games against bots don't count either, so a deck can't farm a record from them
CREATE MATERIALIZED VIEW public."DeckStats" AS
SELECT gp."DeckUuid" AS "Uuid",
       count(*) AS "Games",
       count(*) FILTER (WHERE gp."PlayerId" = g."WinnerId") AS "Wins",
       count(*) FILTER (
           WHERE gp."PlayerId" = g."WinnerId"
             AND g."WinReason" IN ('keys', 'concede')
             AND COALESCE(gp."Turn", 0) >= 3
             AND COALESCE(opp."Keys", 0) = 0
       ) AS "DominantWins"
FROM public."GamePlayers" gp
JOIN public."Games" g ON g."Id" = gp."GameId"
LEFT JOIN public."GamePlayers" opp ON opp."GameId" = gp."GameId" AND opp."PlayerId" <> gp."PlayerId"
WHERE gp."DeckUuid" IS NOT NULL
  AND opp."DeckUuid" IS DISTINCT FROM gp."DeckUuid"
  AND g."WinnerId" IS NOT NULL
  AND g."FinishedAt" IS NOT NULL
  AND g."GameFormat" IS DISTINCT FROM 'sealed'
  AND NOT g."HasBot"
  AND g."StartedAt" >= now() - interval '12 months'
GROUP BY gp."DeckUuid";

CREATE UNIQUE INDEX "IX_DeckStats_Uuid" ON public."DeckStats" USING btree ("Uuid");

-- Down Migration
DROP MATERIALIZED VIEW public."DeckStats";

CREATE MATERIALIZED VIEW public."DeckStats" AS
SELECT gp."DeckUuid" AS "Uuid",
       count(*) AS "Games",
       count(*) FILTER (WHERE gp."PlayerId" = g."WinnerId") AS "Wins",
       count(*) FILTER (
           WHERE gp."PlayerId" = g."WinnerId"
             AND g."WinReason" IN ('keys', 'concede')
             AND COALESCE(gp."Turn", 0) >= 3
             AND COALESCE(opp."Keys", 0) = 0
       ) AS "DominantWins"
FROM public."GamePlayers" gp
JOIN public."Games" g ON g."Id" = gp."GameId"
LEFT JOIN public."GamePlayers" opp ON opp."GameId" = gp."GameId" AND opp."PlayerId" <> gp."PlayerId"
WHERE gp."DeckUuid" IS NOT NULL
  AND opp."DeckUuid" IS DISTINCT FROM gp."DeckUuid"
  AND g."WinnerId" IS NOT NULL
  AND g."FinishedAt" IS NOT NULL
  AND g."GameFormat" IS DISTINCT FROM 'sealed'
  AND g."StartedAt" >= now() - interval '12 months'
GROUP BY gp."DeckUuid";

CREATE UNIQUE INDEX "IX_DeckStats_Uuid" ON public."DeckStats" USING btree ("Uuid");

ALTER TABLE public."Games" DROP COLUMN "HasBot";

DELETE FROM public."UserRoles" WHERE "RoleId" = 18;
DELETE FROM public."Roles" WHERE "Id" = 18;
SELECT pg_catalog.setval('public."Roles_Id_seq"', 17, true);
