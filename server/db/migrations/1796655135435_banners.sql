-- Up Migration
CREATE TABLE public."Banners" (
    "Id" integer GENERATED ALWAYS AS IDENTITY,
    "Title" text NOT NULL,
    "LinkUrl" text,
    "EventDate" date,
    "ShowFrom" timestamp with time zone NOT NULL,
    "ShowUntil" timestamp with time zone NOT NULL,
    "ImageToken" text,
    "ImageContentType" text,
    "Image" bytea,
    "CreatedBy" text,
    "CreatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "PK_Banners" PRIMARY KEY ("Id"),
    CONSTRAINT "CK_Banners_Window" CHECK ("ShowUntil" > "ShowFrom"),
    CONSTRAINT "CK_Banners_Image" CHECK (
        ("Image" IS NULL AND "ImageToken" IS NULL AND "ImageContentType" IS NULL)
        OR ("Image" IS NOT NULL AND "ImageToken" IS NOT NULL AND "ImageContentType" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "IX_Banners_ImageToken" ON public."Banners" ("ImageToken");
CREATE INDEX "IX_Banners_ShowUntil" ON public."Banners" ("ShowUntil");

INSERT INTO public."Roles" ("Id", "Name") VALUES (17, 'BannerManager');
SELECT pg_catalog.setval('public."Roles_Id_seq"', 17, true);

-- Down Migration
DELETE FROM public."UserRoles" WHERE "RoleId" = 17;
DELETE FROM public."Roles" WHERE "Id" = 17;
SELECT pg_catalog.setval('public."Roles_Id_seq"', 16, true);

DROP TABLE public."Banners";
