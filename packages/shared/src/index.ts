/** Display name stored as `signedBy` when a report is signed (spec §0). */
export const SIGNER_NAME = "Dr. Demo Radiologist";

export { checkLaterality, type LateralityIssue } from "./laterality.ts";
export {
  exceedsJsonDepth,
  inspectReportDocument,
  reportDocumentSchema,
} from "./report-document.ts";

export type ReportStatus = "unread" | "draft" | "signed";
export type Priority = "routine" | "urgent" | "stat";

/** One row of `GET /api/studies`. Dates are ISO strings. */
export type StudyListItem = {
  id: string;
  accession: string;
  patientName: string;
  patientMrn: string;
  patientSex: string;
  patientDob: string;
  modality: string;
  bodyPart: string;
  laterality: string;
  description: string;
  studyDate: string;
  priority: Priority;
  reportStatus: ReportStatus;
  updatedAt: string | null;
};
