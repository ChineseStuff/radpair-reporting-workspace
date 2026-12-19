import { describe, expect, it } from "vitest";

import type { StudyListItem } from "@radpair/shared";

import { countByStatus, filterByStatus, parseStatusFilter } from "./worklist.ts";

function study(id: string, reportStatus: StudyListItem["reportStatus"]): StudyListItem {
  return {
    id,
    accession: `ACC-${id}`,
    patientName: "Test Patient",
    patientMrn: "DEMO",
    patientSex: "F",
    patientDob: "1970-01-01",
    modality: "CR",
    bodyPart: "Knee",
    laterality: "left",
    description: "XR LEFT KNEE",
    studyDate: "2026-12-01T10:00:00.000Z",
    priority: "routine",
    reportStatus,
    updatedAt: null,
  };
}

const studies = [
  study("1", "unread"),
  study("2", "draft"),
  study("3", "unread"),
  study("4", "signed"),
];

describe("countByStatus", () => {
  it("counts every status and the total", () => {
    expect(countByStatus(studies)).toEqual({ all: 4, unread: 2, draft: 1, signed: 1 });
  });

  it("returns zeros for an empty worklist", () => {
    expect(countByStatus([])).toEqual({ all: 0, unread: 0, draft: 0, signed: 0 });
  });
});

describe("filterByStatus", () => {
  it("keeps only the studies with the chosen status, in order", () => {
    expect(filterByStatus(studies, "unread").map((s) => s.id)).toEqual(["1", "3"]);
  });

  it("returns every study for the all filter", () => {
    expect(filterByStatus(studies, "all")).toEqual(studies);
  });
});

describe("worklist helpers on boundary input", () => {
  it("does not mutate the studies it counts or filters", () => {
    const before = JSON.stringify(studies);
    countByStatus(studies);
    filterByStatus(studies, "draft");

    expect(JSON.stringify(studies)).toBe(before);
  });

  it("uses the first status when the URL repeats the parameter", () => {
    const params = new URLSearchParams("status=draft&status=signed");

    expect(parseStatusFilter(params.get("status"))).toBe("draft");
  });
});

describe("parseStatusFilter", () => {
  it.each(["all", "unread", "draft", "signed"])("accepts %s", (value) => {
    expect(parseStatusFilter(value)).toBe(value);
  });

  it.each([null, "", "SIGNED", "pending", "draft,signed"])("falls back to all for %s", (value) => {
    expect(parseStatusFilter(value)).toBe("all");
  });
});
