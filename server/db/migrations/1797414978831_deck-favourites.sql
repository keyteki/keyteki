-- Up Migration
ALTER TABLE public."Decks" ADD COLUMN "IsFavourite" boolean DEFAULT false NOT NULL;

-- Down Migration
ALTER TABLE public."Decks" DROP COLUMN "IsFavourite";
