import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";

const app = buildApp();
let studyId: string;
let imageId: string;
const missingId = "7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const figure = (id: string, caption = "Example") => ({
  type: "keyImage",
  attrs: { imageId: id, caption },
});
const doc = (...content: object[]) => ({ type: "doc", content });
const body = (content: object = doc(paragraph("Findings")), baseVersion = 0) => ({
  content,
  baseVersion,
});
const save = (payload: object = body(), id = studyId) =>
  app.inject({ method: "PUT", url: `/api/studies/${id}/report`, payload });
const sign = (baseVersion: number) =>
  app.inject({
    method: "POST",
    url: `/api/studies/${studyId}/report/sign`,
    payload: { baseVersion },
  });
const read = async () =>
  (await app.inject({ method: "GET", url: `/api/studies/${studyId}` })).json().report;

const makeStudy = (accession: string) =>
  prisma.study.create({
    data: {
      accession,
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
      images: {
        create: { url: "/images/demo.jpg", label: "AP", width: 1, height: 1, sortOrder: 1 },
      },
    },
    include: { images: true },
  });

beforeEach(async () => {
  await prisma.study.deleteMany();
  const study = await makeStudy("WRITE");
  studyId = study.id;
  imageId = study.images[0]!.id;
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("report writes", () => {
  it("creates and updates a draft, preserving figure position and formatting on read", async () => {
    const content = doc(paragraph("Before"), figure(imageId, "  Caption  "), paragraph("After"));
    const first = await save(body(content));
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ version: 1, updatedAt: expect.any(String), status: "draft" });
    const second = await save(body(content, 1));
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({ version: 2, status: "draft" });
    expect(await read()).toMatchObject({
      version: 2,
      content: doc(paragraph("Before"), figure(imageId, "Caption"), paragraph("After")),
    });
  });

  it("rejects stale saves and signatures with the current report", async () => {
    expect((await save()).statusCode).toBe(200);
    const current = await read();
    for (const response of [
      await save(body(doc(paragraph("Stale")), 0)),
      await save(body(doc(paragraph("Stale")), 2 ** 31)),
      await sign(0),
    ]) {
      expect(response.statusCode).toBe(409);
      expect(response.json().error).toMatchObject({
        code: "VERSION_CONFLICT",
        details: { report: current },
      });
    }
    expect(await read()).toEqual(current);
  });

  it("allows one winner for concurrent creates and for concurrent save/sign", async () => {
    const first = doc(paragraph("First"));
    const other = doc(paragraph("Other"));
    const drafts = await Promise.all([save(body(first)), save(body(other))]);
    expect(drafts.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(drafts.find((response) => response.statusCode === 409)?.json().error.code).toBe(
      "VERSION_CONFLICT",
    );
    const created = drafts[0].statusCode === 200 ? first : other;
    expect((await read()).content).toEqual(created);
    const changed = doc(paragraph("New"));
    const writes = await Promise.all([save(body(changed, 1)), sign(1)]);
    expect(writes.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    const winner = writes[1].statusCode === 200 ? "signed" : "draft";
    const current = await read();
    expect(writes.find((response) => response.statusCode === 409)?.json().error).toMatchObject({
      code: winner === "signed" ? "REPORT_SIGNED" : "VERSION_CONFLICT",
      details: { report: current },
    });
    expect(current).toMatchObject({
      version: 2,
      status: winner,
      content: winner === "signed" ? created : changed,
    });
  });

  it("signs with the demo signer and refuses all later writes without changing the row", async () => {
    expect((await save()).statusCode).toBe(200);
    const signed = await sign(1);
    expect(signed.statusCode).toBe(200);
    expect(signed.json()).toMatchObject({
      status: "signed",
      version: 2,
      signedBy: "Dr. Demo Radiologist",
      signedAt: expect.any(String),
    });
    const current = await read();
    expect(current).toEqual(signed.json());
    const before = await prisma.report.findUnique({ where: { studyId } });
    for (const baseVersion of [2, 1]) {
      for (const response of [
        await save(body(doc(paragraph("Overwrite")), baseVersion)),
        await sign(baseVersion),
      ]) {
        expect(response.statusCode).toBe(409);
        expect(response.json().error).toMatchObject({
          code: "REPORT_SIGNED",
          details: { report: current },
        });
      }
    }
    expect(await read()).toEqual(current);
    expect(await prisma.report.findUnique({ where: { studyId } })).toEqual(before);
  });

  it("rejects invalid versions on both routes without changing the stored row", async () => {
    expect((await save()).statusCode).toBe(200);
    const before = await prisma.report.findUnique({ where: { studyId } });
    for (const baseVersion of [-1, "1", 1.5, null, undefined]) {
      for (const method of ["PUT", "POST"] as const) {
        const response = await app.inject({
          method,
          url: `/api/studies/${studyId}/report${method === "POST" ? "/sign" : ""}`,
          payload:
            method === "PUT"
              ? { ...body(doc(paragraph("Changed"))), baseVersion }
              : { baseVersion },
        });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toEqual({
          error: {
            code: "BAD_REQUEST",
            message: expect.any(String),
            details: { path: ["baseVersion"] },
          },
        });
        expect(await prisma.report.findUnique({ where: { studyId } })).toEqual(before);
      }
    }
  });

  it("rejects an empty report and requires a caption only when signing", async () => {
    expect((await save(body(doc(paragraph("  "))))).statusCode).toBe(200);
    const empty = await sign(1);
    expect(empty.statusCode).toBe(422);
    expect(empty.json().error.code).toBe("REPORT_EMPTY");
    expect((await save(body(doc(paragraph("Finding"), figure(imageId, "  ")), 1))).statusCode).toBe(
      200,
    );
    const caption = await sign(2);
    expect(caption.statusCode).toBe(422);
    expect(caption.json().error).toMatchObject({ code: "CAPTION_REQUIRED", details: { imageId } });
    expect(await read()).toMatchObject({ status: "draft", version: 2 });
  });
});

describe("AC-X2 rejects invalid writes", () => {
  it.each([
    ["malformed JSON", 400, "INVALID_JSON", () => "{", "application/json"],
    ["wrong content type", 415, "UNSUPPORTED_MEDIA_TYPE", () => "not JSON", "text/plain"],
    [
      "2 MB body",
      413,
      "PAYLOAD_TOO_LARGE",
      () => body(doc(paragraph("x".repeat(2 * 1024 * 1024)))),
    ],
    [
      "50 levels",
      400,
      "TOO_DEEPLY_NESTED",
      () => body(Array.from({ length: 50 }).reduce<object>((child) => ({ child }), {})),
    ],
    ["unknown node", 422, "INVALID_DOCUMENT", () => body(doc({ type: "unknown" }))],
    [
      "extra property",
      422,
      "INVALID_DOCUMENT",
      () => body(doc({ type: "paragraph", extra: true })),
    ],
    ["long caption", 422, "INVALID_DOCUMENT", () => body(doc(figure(imageId, "x".repeat(201))))],
    [
      "foreign image",
      422,
      "UNKNOWN_IMAGE",
      async () => body(doc(figure((await makeStudy("FOREIGN")).images[0]!.id))),
    ],
    [
      "duplicate image",
      422,
      "DUPLICATE_KEY_IMAGE",
      () => body(doc(figure(imageId), figure(imageId.toUpperCase()))),
    ],
    ["negative version", 400, "BAD_REQUEST", () => body(undefined, -1)],
    ["string version", 400, "BAD_REQUEST", () => ({ ...body(), baseVersion: "0" })],
    ["missing version", 400, "BAD_REQUEST", () => ({ content: doc(paragraph("Text")) })],
    ["long text", 422, "INVALID_DOCUMENT", () => body(doc(paragraph("x".repeat(50_001))))],
    [
      "too many images",
      422,
      "INVALID_DOCUMENT",
      () =>
        body(
          doc(
            ...Array.from({ length: 21 }, (_, i) =>
              figure(imageId.replace(/.$/, i.toString(16).slice(-1))),
            ),
          ),
        ),
    ],
  ] satisfies readonly (readonly [
    string,
    number,
    string,
    () => object | string | Promise<object>,
    string?,
  ])[])("%s", async (_name, status, code, payload, contentType?) => {
    const response = await app.inject({
      method: "PUT",
      url: `/api/studies/${studyId}/report`,
      headers: { "content-type": contentType ?? "application/json" },
      payload: await payload(),
    });
    expect(response.statusCode).toBe(status);
    expect(response.json().error.code).toBe(code);
    if (code === "BAD_REQUEST") expect(response.json().error.details.path).toEqual(["baseVersion"]);
    if (code === "INVALID_DOCUMENT")
      expect(response.json().error.details.path).toEqual(expect.any(Array));
    expect(await read()).toBeNull();
  });

  it.each([
    ["not-a-uuid", 400, "INVALID_ID"],
    [missingId, 404, "NOT_FOUND"],
  ] as const)("rejects study %s", async (id, status, code) => {
    const response = await save(body(), id);
    expect(response.statusCode).toBe(status);
    expect(response.json().error.code).toBe(code);
    expect(await prisma.report.count()).toBe(0);
  });
});
