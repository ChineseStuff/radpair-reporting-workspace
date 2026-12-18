import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/db.ts";
import { AppError } from "../lib/errors.ts";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/api/health", async (request) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      request.log.error(error);
      throw new AppError(503, "DATABASE_UNAVAILABLE", "Database is not reachable");
    }
    return { status: "ok" };
  });
}
