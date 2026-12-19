import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { seed } from "../prisma/seed.ts";
import { buildApp } from "../src/app.ts";
import { prisma } from "../src/lib/db.ts";

const app = buildApp();

type KeyImageNode = { type: string; attrs?: { imageId: string; caption: string } };

function keyImages(content: unknown): KeyImageNode[] {
  const nodes = (content as { content?: KeyImageNode[] } | undefined)?.content ?? [];

  return nodes.filter((node) => node.type === "keyImage");
}

beforeEach(async () => {
  await prisma.report.deleteMany();
  await prisma.studyImage.deleteMany();
  await prisma.study.deleteMany();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("seed", () => {
  it("creates at least 8 studies with unread, draft and signed reports", async () => {
    expect(await seed()).toBe(true);

    const response = await app.inject({ method: "GET", url: "/api/studies" });
    const studies: { reportStatus: string }[] = response.json();
    const count = (status: string) => studies.filter((s) => s.reportStatus === status).length;

    expect(studies.length).toBeGreaterThanOrEqual(8);
    expect(count("unread")).toBeGreaterThan(0);
    expect(count("draft")).toBeGreaterThanOrEqual(1);
    expect(count("signed")).toBe(1);
  });

  it("gives every study 2 to 4 images and places key images from the same study", async () => {
    await seed();

    const studies = await prisma.study.findMany({ include: { images: true, report: true } });
    for (const study of studies) {
      expect(study.images.length).toBeGreaterThanOrEqual(2);
      expect(study.images.length).toBeLessThanOrEqual(4);

      const studyImageIds = study.images.map((image) => image.id);
      for (const node of keyImages(study.report?.content)) {
        expect(studyImageIds).toContain(node.attrs?.imageId);
      }
    }

    const draftsWithFigures = studies.filter(
      (s) => s.report?.status === "draft" && keyImages(s.report.content).length > 0,
    );
    expect(draftsWithFigures.length).toBeGreaterThanOrEqual(1);
  });

  it("skips when studies already exist", async () => {
    await seed();
    const before = await prisma.study.count();

    expect(await seed()).toBe(false);
    expect(await prisma.study.count()).toBe(before);
  });
});
