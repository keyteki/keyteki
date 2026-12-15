-- Up Migration
-- A profile saved without a username in 2020 cleared it. Too long for a player to have registered, so it can't clash
UPDATE public."Users" SET "Username" = 'unnamed-account-' || "Id" WHERE "Username" IS NULL;
ALTER TABLE public."Users" ALTER COLUMN "Username" SET NOT NULL;

-- Down Migration
ALTER TABLE public."Users" ALTER COLUMN "Username" DROP NOT NULL;
