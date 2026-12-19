import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";

const app = buildApp();

const reportContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Findings" }] },
    { type: "paragraph", content: [{ type: "text", text: "Normal." }] },
  ],
};

function studyData(accession: string, studyDate: string) {
  return {
    accession,
    patientName: "Test Patient",
    patientMrn: "DEMO-TEST",
    patientSex: "F",
    patientDob: new Date("1970-05-04"),
    modality: "CR",
    bodyPart: "Knee",
    laterality: "left",
    description: "XR LEFT KNEE 3 VIEWS",
    studyDate: new Date(studyDate),
    priority: "routine",
  };
}

async function resetDatabase() {
  await prisma.report.deleteMany();
  await prisma.studyImage.deleteMany();
  await prisma.study.deleteMany();
}

beforeEach(resetDatabase);

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("GET /api/health", () => {
  it("returns 200 when the database is reachable", async () => {
    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });
});

describe("GET /api/studies", () => {
  it("lists studies newest first with a derived report status", async () => {
    const unread = await prisma.study.create({
      data: studyData("ACC-T-1", "2026-12-01T10:00:00Z"),
    });
    const draft = await prisma.study.create({
      data: {
        ...studyData("ACC-T-2", "2026-12-03T10:00:00Z"),
        report: { create: { content: reportContent } },
      },
    });
    const signed = await prisma.study.create({
      data: {
        ...studyData("ACC-T-3", "2026-12-02T10:00:00Z"),
        report: {
          create: {
            content: reportContent,
            status: "signed",
            signedAt: new Date(),
            signedBy: "Dr. Demo Radiologist",
          },
        },
      },
    });

    const response = await app.inject({ method: "GET", url: "/api/studies" });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.map((s: { id: string }) => s.id)).toEqual([draft.id, signed.id, unread.id]);
    expect(body.map((s: { reportStatus: string }) => s.reportStatus)).toEqual([
      "draft",
      "signed",
      "unread",
    ]);
    expect(body[2].updatedAt).toBeNull();
    expect(body[0]).toMatchObject({
      accession: "ACC-T-2",
      patientName: "Test Patient",
      patientMrn: "DEMO-TEST",
      patientDob: "1970-05-04",
      studyDate: "2026-12-03T10:00:00.000Z",
      description: "XR LEFT KNEE 3 VIEWS",
      modality: "CR",
      priority: "routine",
    });
    expect(typeof body[0].updatedAt).toBe("string");
  });

  it("returns an empty list when there are no studies", async () => {
    const response = await app.inject({ method: "GET", url: "/api/studies" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });
});

describe("GET /api/studies/:id", () => {
  it("returns the study with images in order and report null when unread", async () => {
    const study = await prisma.study.create({
      data: {
        ...studyData("ACC-T-1", "2026-12-01T10:00:00Z"),
        images: {
          create: [
            { url: "/images/b.jpg", label: "Lateral", width: 800, height: 600, sortOrder: 2 },
            { url: "/images/a.jpg", label: "AP", width: 600, height: 800, sortOrder: 1 },
          ],
        },
      },
    });

    const response = await app.inject({ method: "GET", url: `/api/studies/${study.id}` });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({ id: study.id, accession: "ACC-T-1", report: null });
    expect(body.images).toHaveLength(2);
    expect(body.images[0]).toEqual({
      id: expect.any(String),
      url: "/images/a.jpg",
      label: "AP",
      width: 600,
      height: 800,
    });
    expect(body.images[1].label).toBe("Lateral");
  });

  it("returns the report with content, version and signature fields", async () => {
    const signedAt = new Date("2026-12-05T08:30:00Z");
    const study = await prisma.study.create({
      data: {
        ...studyData("ACC-T-1", "2026-12-01T10:00:00Z"),
        report: {
          create: {
            content: reportContent,
            status: "signed",
            version: 3,
            signedAt,
            signedBy: "Dr. Demo Radiologist",
          },
        },
      },
    });

    const response = await app.inject({ method: "GET", url: `/api/studies/${study.id}` });

    expect(response.statusCode).toBe(200);
    expect(response.json().report).toEqual({
      status: "signed",
      content: reportContent,
      version: 3,
      updatedAt: expect.any(String),
      signedAt: "2026-12-05T08:30:00.000Z",
      signedBy: "Dr. Demo Radiologist",
    });
  });

  it("returns 400 INVALID_ID for a malformed id", async () => {
    const response = await app.inject({ method: "GET", url: "/api/studies/not-a-uuid" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        code: "INVALID_ID",
        message: "Study id must be a UUID",
        details: { id: "not-a-uuid" },
      },
    });
  });

  it("returns 404 NOT_FOUND for an unknown study", async () => {
    const id = "7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";
    const response = await app.inject({ method: "GET", url: `/api/studies/${id}` });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Study not found", details: { id } },
    });
  });
});

describe("unknown routes", () => {
  it("returns 404 in the standard error shape", async () => {
    const response = await app.inject({ method: "GET", url: "/api/nope" });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });
});
