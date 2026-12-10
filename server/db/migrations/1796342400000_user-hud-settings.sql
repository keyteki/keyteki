-- Up Migration
ALTER TABLE public."Users" ADD COLUMN "Settings_Hud" jsonb;

-- Down Migration
ALTER TABLE public."Users" DROP COLUMN "Settings_Hud";
