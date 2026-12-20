const invalidDocument = [422, "INVALID_DOCUMENT"] as const;

// Tuples follow AppError's argument order: HTTP status, API code, optional fixed message.
export const HEALTH_ERRORS = {
  DATABASE_UNAVAILABLE: [503, "DATABASE_UNAVAILABLE", "Database is not reachable"],
} as const;

export const STUDY_ERRORS = {
  INVALID_ID: [400, "INVALID_ID", "Study id must be a UUID"],
  NOT_FOUND: [404, "NOT_FOUND", "Study not found"],
} as const;

export const REPORT_ERRORS = {
  // Uses the existing 500 shape so the client treats it exactly like a real server error.
  SIMULATED_FAILURE: [500, "INTERNAL_ERROR", "Simulated server error"],
  UNSUPPORTED_MEDIA_TYPE: [415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json"],
  TOO_DEEPLY_NESTED: [400, "TOO_DEEPLY_NESTED", "JSON nesting exceeds 20 levels"],
  INVALID_DOCUMENT: invalidDocument,
  BAD_REQUEST: [400, "BAD_REQUEST"],
  REPORT_SIGNED: [409, "REPORT_SIGNED", "This report is already signed"],
  VERSION_CONFLICT: [409, "VERSION_CONFLICT", "This report version is no longer current"],
  PAYLOAD_TOO_LARGE: [413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MB"],
  INVALID_JSON: [400, "INVALID_JSON", "Request body must be valid JSON"],
  TEXT_LIMIT: [...invalidDocument, "Report text exceeds 50,000 characters"],
  IMAGE_LIMIT: [...invalidDocument, "Report contains more than 20 key images"],
  UNKNOWN_IMAGE: [422, "UNKNOWN_IMAGE", "Image is not in this study"],
  DUPLICATE_KEY_IMAGE: [422, "DUPLICATE_KEY_IMAGE", "Image is already in this report"],
  REPORT_EMPTY: [422, "REPORT_EMPTY", "A report must contain text before signing"],
  CAPTION_REQUIRED: [422, "CAPTION_REQUIRED", "Every key image needs a caption before signing"],
} as const;
