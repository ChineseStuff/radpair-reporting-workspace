import type { FastifyInstance, FastifyRequest } from "fastify";

import { SIGNER_NAME } from "@radpair/shared";

import type { Report } from "../../generated/prisma/client.ts";
import { REPORT_ERRORS, STUDY_ERRORS } from "../../lib/api-errors.ts";
import { prisma } from "../../lib/db.ts";
import { AppError } from "../../lib/errors.ts";
import { toReport } from "../../lib/report-response.ts";
import { requireStudyId } from "../../lib/study-id.ts";
import {
  ensureReportCanBeSigned,
  parseSaveBody,
  parseSignBody,
  requireJson,
  validateDraftContent,
} from "./validators.ts";

function writeConflict(report: Report | null): never {
  const details = { report: report && toReport(report) };
  if (report?.status === "signed") {
    throw new AppError(...REPORT_ERRORS.REPORT_SIGNED, details);
  }
  throw new AppError(...REPORT_ERRORS.VERSION_CONFLICT, details);
}

async function requireStudy(id: string) {
  const study = await prisma.study.findUnique({ where: { id }, select: { id: true } });
  if (!study) throw new AppError(...STUDY_ERRORS.NOT_FOUND, { id });
}

export async function reportRoutes(
  app: FastifyInstance,
  { allowFaultInjection }: { allowFaultInjection: boolean },
) {
  app.setErrorHandler((error, _request, _reply) => {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      throw new AppError(...REPORT_ERRORS.PAYLOAD_TOO_LARGE);
    }
    if (code === "FST_ERR_CTP_INVALID_JSON_BODY" || code === "FST_ERR_CTP_EMPTY_JSON_BODY") {
      throw new AppError(...REPORT_ERRORS.INVALID_JSON);
    }
    throw error;
  });
  const options = {
    onRequest: async (request: FastifyRequest) => requireJson(request),
    bodyLimit: 1024 * 1024,
  };

  app.put<{ Params: { id: string } }>("/api/studies/:id/report", options, async (request) => {
    // Demo switch: fail this save before any write, so reviewers can see a failed save.
    if (allowFaultInjection && request.headers["x-fault-injection"] === "fail-save") {
      throw new AppError(...REPORT_ERRORS.SIMULATED_FAILURE);
    }
    const { id: studyId } = request.params;
    requireStudyId(studyId);
    const { content, baseVersion } = parseSaveBody(request.body);
    await requireStudy(studyId);
    await validateDraftContent(studyId, content);

    if (baseVersion > 2_147_483_647) {
      writeConflict(await prisma.report.findUnique({ where: { studyId } }));
    }

    const [saved] =
      baseVersion === 0
        ? await prisma.report.createManyAndReturn({
            data: { studyId, content },
            skipDuplicates: true,
          })
        : await prisma.report.updateManyAndReturn({
            where: { studyId, version: baseVersion, status: "draft" },
            data: { content, version: { increment: 1 } },
          });
    if (!saved) writeConflict(await prisma.report.findUnique({ where: { studyId } }));

    return {
      version: saved.version,
      updatedAt: saved.updatedAt.toISOString(),
      status: saved.status,
    };
  });

  app.post<{ Params: { id: string } }>("/api/studies/:id/report/sign", options, async (request) => {
    const { id: studyId } = request.params;
    requireStudyId(studyId);
    const { baseVersion } = parseSignBody(request.body);
    await requireStudy(studyId);
    const current = await prisma.report.findUnique({ where: { studyId } });
    if (!current) {
      if (baseVersion !== 0) writeConflict(null);
      throw new AppError(...REPORT_ERRORS.REPORT_EMPTY);
    }
    if (current.status !== "draft" || current.version !== baseVersion) writeConflict(current);

    ensureReportCanBeSigned(current.content);
    const [signed] = await prisma.report.updateManyAndReturn({
      where: { studyId, version: baseVersion, status: "draft" },
      data: {
        status: "signed",
        signedAt: new Date(),
        signedBy: SIGNER_NAME,
        version: { increment: 1 },
      },
    });
    if (!signed) writeConflict(await prisma.report.findUnique({ where: { studyId } }));

    return toReport(signed);
  });
}
