import type { FastifyInstance } from "fastify";

import type { Priority, ReportStatus, StudyListItem } from "@radpair/shared";

import type { Study } from "../generated/prisma/client.ts";
import { STUDY_ERRORS } from "../lib/api-errors.ts";
import { prisma } from "../lib/db.ts";
import { AppError } from "../lib/errors.ts";
import { toReport } from "../lib/report-response.ts";
import { requireStudyId } from "../lib/study-id.ts";

function toStudy(study: Study) {
  return {
    id: study.id,
    accession: study.accession,
    patientName: study.patientName,
    patientMrn: study.patientMrn,
    patientSex: study.patientSex,
    patientDob: study.patientDob.toISOString().slice(0, 10),
    modality: study.modality,
    bodyPart: study.bodyPart,
    laterality: study.laterality,
    description: study.description,
    studyDate: study.studyDate.toISOString(),
    priority: study.priority as Priority,
  };
}

export async function studiesRoutes(app: FastifyInstance) {
  app.get("/api/studies", async (): Promise<StudyListItem[]> => {
    const studies = await prisma.study.findMany({
      orderBy: { studyDate: "desc" },
      include: { report: { select: { status: true, updatedAt: true } } },
    });

    return studies.map((study) => ({
      ...toStudy(study),
      reportStatus: (study.report?.status ?? "unread") as ReportStatus,
      updatedAt: study.report?.updatedAt.toISOString() ?? null,
    }));
  });

  app.get<{ Params: { id: string } }>("/api/studies/:id", async (request) => {
    const { id } = request.params;
    requireStudyId(id);

    const study = await prisma.study.findUnique({
      where: { id },
      include: { images: { orderBy: { sortOrder: "asc" } }, report: true },
    });
    if (!study) {
      throw new AppError(...STUDY_ERRORS.NOT_FOUND, { id });
    }

    const { report } = study;

    return {
      ...toStudy(study),
      images: study.images.map(({ id, url, label, width, height }) => ({
        id,
        url,
        label,
        width,
        height,
      })),
      report: report && toReport(report),
    };
  });
}
