import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";

const enabled = buildApp({}, { allowFaultInjection: true });
const disabled = buildApp();
let studyId: string;

const payload = { baseVersion: 0, content: { type: "doc", content: [{ type: "paragraph" }] } };
const save = (app: typeof enabled, headers: Record<string, string> = {}) =>
  app.inject({ method: "PUT", url: `/api/studies/${studyId}/report`, payload, headers });

beforeEach(async () => {
  await prisma.study.deleteMany();
  const study = await prisma.study.create({
    data: {
      accession: "FAULT",
      patientName: "Test Patient",
      patientMrn: "DEMO",
      patientSex: "O",
      patientDob: new Date("1980-01-01"),
      modality: "CR",
      bodyPart: "Knee",
      laterality: "left",
      description: "XR LEFT KNEE",
      studyDate: new Date("2026-01-01"),
      priority: "routine",
    },
  });
  studyId = study.id;
});

afterAll(async () => {
  await Promise.all([enabled.close(), disabled.close()]);
  await prisma.$disconnect();
});

describe("save fault injection", () => {
  it("fails the save with a structured 500 and writes nothing when enabled", async () => {
    const response = await save(enabled, { "x-fault-injection": "fail-save" });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Simulated server error", details: {} },
    });
    expect(await prisma.report.count()).toBe(0);
  });

  it("ignores the header when fault injection is disabled", async () => {
    const response = await save(disabled, { "x-fault-injection": "fail-save" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ version: 1, status: "draft" });
  });

  it("saves normally without the header even when enabled", async () => {
    const response = await save(enabled);

    expect(response.statusCode).toBe(200);
  });
});
