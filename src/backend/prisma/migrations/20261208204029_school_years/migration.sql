-- CreateTable
CREATE TABLE "school_year" (
    "id" TEXT NOT NULL,
    "firstYear" INTEGER NOT NULL,
    "feeCents" INTEGER,
    "helloAssoFormSlug" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "school_year_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_year_firstYear_key" ON "school_year"("firstYear");

-- CreateIndex
CREATE UNIQUE INDEX "school_year_helloAssoFormSlug_key" ON "school_year"("helloAssoFormSlug");
