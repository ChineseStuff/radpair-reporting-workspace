import { z } from "zod";

import { STUDY_ERRORS } from "./api-errors.ts";
import { AppError } from "./errors.ts";

const studyIdSchema = z.uuid();

export function requireStudyId(id: string) {
  if (!studyIdSchema.safeParse(id).success) {
    throw new AppError(...STUDY_ERRORS.INVALID_ID, { id });
  }
}
