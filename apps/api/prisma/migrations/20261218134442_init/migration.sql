CREATE TABLE "studies" (
    "id" UUID NOT NULL,
    "accession" TEXT NOT NULL,
    "patient_name" TEXT NOT NULL,
    "patient_mrn" TEXT NOT NULL,
    "patient_sex" TEXT NOT NULL,
    "patient_dob" DATE NOT NULL,
    "modality" TEXT NOT NULL,
    "body_part" TEXT NOT NULL,
    "laterality" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "study_date" TIMESTAMPTZ NOT NULL,
    "priority" TEXT NOT NULL,

    CONSTRAINT "studies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "study_images" (
    "id" UUID NOT NULL,
    "study_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "study_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "study_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "signed_at" TIMESTAMPTZ,
    "signed_by" TEXT,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "studies_accession_key" ON "studies"("accession");
CREATE INDEX "study_images_study_id_idx" ON "study_images"("study_id");
CREATE UNIQUE INDEX "reports_study_id_key" ON "reports"("study_id");

-- AddForeignKey
ALTER TABLE "study_images" ADD CONSTRAINT "study_images_study_id_fkey" FOREIGN KEY ("study_id") REFERENCES "studies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_study_id_fkey" FOREIGN KEY ("study_id") REFERENCES "studies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
