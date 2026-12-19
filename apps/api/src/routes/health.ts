import type { FastifyInstance } from "fastify";

import { HEALTH_ERRORS } from "../lib/api-errors.ts";
import { prisma } from "../lib/db.ts";
import { AppError } from "../lib/errors.ts";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/api/health", async (request) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      request.log.error(error);
      throw new AppError(...HEALTH_ERRORS.DATABASE_UNAVAILABLE);
    }

    return { status: "ok" };
  });
}
