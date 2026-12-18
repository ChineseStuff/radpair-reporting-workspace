import Fastify, { type FastifyServerOptions } from "fastify";
import { registerErrorHandling } from "./lib/errors.ts";
import { healthRoutes } from "./routes/health.ts";
import { studiesRoutes } from "./routes/studies.ts";

export function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);
  registerErrorHandling(app);
  app.register(healthRoutes);
  app.register(studiesRoutes);

  return app;
}
