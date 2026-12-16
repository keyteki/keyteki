-- Up Migration
ALTER TABLE public."Users" ADD COLUMN "TermsVersion" integer;
ALTER TABLE public."Users" ADD COLUMN "TermsAcceptedAt" timestamp without time zone;

-- Down Migration
ALTER TABLE public."Users" DROP COLUMN "TermsAcceptedAt";
ALTER TABLE public."Users" DROP COLUMN "TermsVersion";
