-- Up Migration
CREATE TABLE public."UserBackgrounds" (
    "UserId" integer NOT NULL,
    "Token" text NOT NULL,
    "ContentType" text NOT NULL,
    "Image" bytea NOT NULL,
    "UpdatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "PK_UserBackgrounds" PRIMARY KEY ("UserId"),
    CONSTRAINT "FK_UserBackgrounds_Users_UserId" FOREIGN KEY ("UserId") REFERENCES public."Users" ("Id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "IX_UserBackgrounds_Token" ON public."UserBackgrounds" ("Token");

-- Down Migration
DROP TABLE public."UserBackgrounds";
