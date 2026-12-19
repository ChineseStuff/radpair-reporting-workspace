import { z } from "zod";
import type { Priority, ReportStatus, StudyListItem } from "@radpair/shared";
import type { FastifyInstance } from "fastify";
import type { Study } from "../generated/prisma/client.ts";
import { prisma } from "../lib/db.ts";
import { AppError } from "../lib/errors.ts";

const studyIdSchema = z.uuid();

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
    if (!studyIdSchema.safeParse(id).success) {
      throw new AppError(400, "INVALID_ID", "Study id must be a UUID", { id });
    }

    const study = await prisma.study.findUnique({
      where: { id },
      include: { images: { orderBy: { sortOrder: "asc" } }, report: true },
    });
    if (!study) {
      throw new AppError(404, "NOT_FOUND", "Study not found", { id });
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
      report: report && {
        status: report.status,
        content: report.content,
        version: report.version,
        updatedAt: report.updatedAt.toISOString(),
        signedAt: report.signedAt?.toISOString() ?? null,
        signedBy: report.signedBy,
      },
    };
  });
}
