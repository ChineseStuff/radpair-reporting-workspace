import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { seedImages } from "../prisma/seed-images.ts";
import { buildApp } from "../src/app.ts";

const webDist = mkdtempSync(join(tmpdir(), "radpair-web-"));
mkdirSync(join(webDist, "assets"));
writeFileSync(join(webDist, "index.html"), "<!doctype html><title>SPA shell</title>");
writeFileSync(join(webDist, "assets", "app.js"), "console.log('app');");

const withSpa = buildApp({}, { webDist });
const apiOnly = buildApp();

afterAll(async () => {
  await withSpa.close();
  await apiOnly.close();
  rmSync(webDist, { recursive: true, force: true });
});

describe("GET /images/*", () => {
  it("serves every seeded image file as a JPEG", async () => {
    for (const { file } of seedImages) {
      const response = await apiOnly.inject({ method: "GET", url: `/images/${file}` });

      expect(response.statusCode, file).toBe(200);
      expect(response.headers["content-type"], file).toBe("image/jpeg");
    }
  });

  it("returns a JSON 404 for a missing image, even with the SPA enabled", async () => {
    const response = await withSpa.inject({ method: "GET", url: "/images/missing.jpg" });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("does not serve files outside the images directory", async () => {
    const response = await apiOnly.inject({
      method: "GET",
      url: "/images/..%2Fimages%2f..%2F..%2Fpackage.json",
    });

    expect(response.statusCode).toBe(404);
  });
});

describe("single-origin SPA", () => {
  it("serves index.html at / and static assets", async () => {
    const root = await withSpa.inject({ method: "GET", url: "/" });
    const asset = await withSpa.inject({ method: "GET", url: "/assets/app.js" });

    expect(root.statusCode).toBe(200);
    expect(root.body).toContain("SPA shell");
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toContain("console.log");
  });

  it("falls back to index.html for client-side routes", async () => {
    const response = await withSpa.inject({
      method: "GET",
      url: "/studies/7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("SPA shell");
  });

  it("answers HEAD on client-side routes like GET does (curl -I)", async () => {
    const response = await withSpa.inject({ method: "HEAD", url: "/studies/abc" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
  });

  it("keeps unknown /api routes as JSON 404 instead of the SPA", async () => {
    const response = await withSpa.inject({ method: "GET", url: "/api/nope" });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("does not serve the SPA when no build is configured", async () => {
    const response = await apiOnly.inject({ method: "GET", url: "/studies/abc" });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });
});
