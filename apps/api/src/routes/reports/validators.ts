import type { FastifyRequest } from "fastify";
import { z } from "zod";

import { exceedsJsonDepth, inspectReportDocument, reportDocumentSchema } from "@radpair/shared";

import { REPORT_ERRORS } from "../../lib/api-errors.ts";
import { prisma } from "../../lib/db.ts";
import { AppError } from "../../lib/errors.ts";

const version = z.int().nonnegative();
const saveBody = z.strictObject({ baseVersion: version, content: reportDocumentSchema });
const signBody = z.strictObject({ baseVersion: version });

export function requireJson(request: FastifyRequest) {
  if (request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new AppError(...REPORT_ERRORS.UNSUPPORTED_MEDIA_TYPE);
  }
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  if (exceedsJsonDepth(body)) {
    throw new AppError(...REPORT_ERRORS.TOO_DEEPLY_NESTED);
  }
  const result = schema.safeParse(body);
  if (result.success) return result.data;

  const issue = result.error.issues[0]!;
  const path = issue.code === "unrecognized_keys" ? [...issue.path, issue.keys[0]] : issue.path;
  if (path[0] === "content") {
    throw new AppError(...REPORT_ERRORS.INVALID_DOCUMENT, issue.message, { path });
  }

  throw new AppError(...REPORT_ERRORS.BAD_REQUEST, issue.message, { path });
}

export function parseSaveBody(body: unknown) {
  return parseBody(saveBody, body);
}

export function parseSignBody(body: unknown) {
  return parseBody(signBody, body);
}

export async function validateDraftContent(
  studyId: string,
  content: z.infer<typeof reportDocumentSchema>,
) {
  const { images, textLength } = inspectReportDocument(content);
  if (textLength > 50_000)
    throw new AppError(...REPORT_ERRORS.TEXT_LIMIT, { path: ["content", "content"] });
  if (images.length > 20)
    throw new AppError(...REPORT_ERRORS.IMAGE_LIMIT, { path: ["content", "content"] });
  if (images.length === 0) return;

  const rows = await prisma.studyImage.findMany({
    where: { studyId, id: { in: images.map(({ imageId }) => imageId) } },
    select: { id: true },
  });
  const allowed = new Set(rows.map(({ id }) => id));
  const seen = new Set<string>();
  for (const { imageId, path } of images) {
    const details = { imageId, path: ["content", ...path, "imageId"] };
    const normalizedId = imageId.toLowerCase();
    if (!allowed.has(normalizedId)) throw new AppError(...REPORT_ERRORS.UNKNOWN_IMAGE, details);
    if (seen.has(normalizedId)) throw new AppError(...REPORT_ERRORS.DUPLICATE_KEY_IMAGE, details);
    seen.add(normalizedId);
  }
}

export function ensureReportCanBeSigned(content: unknown) {
  const { hasText, images } = inspectReportDocument(reportDocumentSchema.parse(content));
  if (!hasText) throw new AppError(...REPORT_ERRORS.REPORT_EMPTY);
  const uncaptioned = images.find(({ caption }) => !caption);
  if (uncaptioned) {
    const { imageId, path } = uncaptioned;
    throw new AppError(...REPORT_ERRORS.CAPTION_REQUIRED, {
      imageId,
      path: ["content", ...path, "caption"],
    });
  }
}
