import { buildApp } from "./app.ts";

const app = buildApp(
  { logger: true },
  {
    webDist: process.env.WEB_DIST_DIR,
    allowFaultInjection: process.env.ALLOW_FAULT_INJECTION === "true",
  },
);
const port = Number(process.env.PORT ?? 3000);

await app.listen({ port, host: "0.0.0.0" });
