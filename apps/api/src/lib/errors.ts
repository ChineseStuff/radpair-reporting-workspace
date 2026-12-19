import type { FastifyError, FastifyInstance } from "fastify";

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function errorBody(code: string, message: string, details: Record<string, unknown> = {}) {
  return { error: { code, message, details } };
}

export function registerErrorHandling(app: FastifyInstance, options: { spaRoot?: string } = {}) {
  app.setNotFoundHandler((request, reply) => {
    // Client-side routes (e.g. /studies/:id) fall back to the SPA; API and image misses stay JSON.
    const isPage = !request.url.startsWith("/api/") && !request.url.startsWith("/images/");
    const isRead = request.method === "GET" || request.method === "HEAD";
    if (options.spaRoot && isRead && isPage) {
      return reply.type("text/html").sendFile("index.html", options.spaRoot);
    }

    return reply
      .code(404)
      .send(errorBody("NOT_FOUND", `Route ${request.method} ${request.url} not found`));
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.status).send(errorBody(error.code, error.message, error.details));
    }

    if (error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500) {
      return reply
        .code(error.statusCode)
        .send(errorBody(error.code ?? "BAD_REQUEST", error.message));
    }

    request.log.error(error);

    return reply.code(500).send(errorBody("INTERNAL_ERROR", "Unexpected server error"));
  });
}
