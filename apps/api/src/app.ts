import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyServerOptions } from "fastify";
import { resolve } from "node:path";

import { registerErrorHandling } from "./lib/errors.ts";
import { healthRoutes } from "./routes/health.ts";
import { reportRoutes } from "./routes/reports/index.ts";
import { studiesRoutes } from "./routes/studies.ts";

type AppConfig = {
  /** Directory of the built SPA. When set, it is served with an index.html fallback. */
  webDist?: string;
  /** Honour the `x-fault-injection: fail-save` header. */
  allowFaultInjection?: boolean;
};

/** Builds the Fastify app; used by server.ts and by the API tests. */
export function buildApp(options: FastifyServerOptions = {}, config: AppConfig = {}) {
  const app = Fastify(options);
  const webDist = config.webDist ? resolve(config.webDist) : undefined;
  registerErrorHandling(app, { spaRoot: webDist });

  app.register(fastifyStatic, {
    root: resolve(import.meta.dirname, "../static/images"),
    prefix: "/images/",
  });
  if (webDist) {
    app.register(fastifyStatic, {
      root: webDist,
      decorateReply: false,
      wildcard: false,
    });
  }

  app.register(healthRoutes);
  app.register(studiesRoutes);
  app.register(reportRoutes, { allowFaultInjection: config.allowFaultInjection ?? false });

  return app;
}
