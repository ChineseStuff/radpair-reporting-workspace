import type { Report } from "../generated/prisma/client.ts";

export function toReport(report: Report) {
  return {
    status: report.status,
    content: report.content,
    version: report.version,
    updatedAt: report.updatedAt.toISOString(),
    signedAt: report.signedAt?.toISOString() ?? null,
    signedBy: report.signedBy,
  };
}
