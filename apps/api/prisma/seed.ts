import { SIGNER_NAME } from "@radpair/shared";

import { prisma } from "../src/lib/db.ts";
import { seedImages } from "./seed-images.ts";

// Fake demo data only 10 studies, two drafts with key images,
// one signed report, the rest unread.

type ReportSeed = {
  status: "draft" | "signed";
  sections: { clinicalHistory: string; technique: string; findings: string; impression: string };
  keyImages: { file: string; caption: string }[];
};

type StudySeed = {
  accession: string;
  patientName: string;
  patientMrn: string;
  patientSex: "F" | "M" | "O";
  patientDob: string;
  modality: "CR" | "CT" | "MR" | "US";
  bodyPart: string;
  laterality: "left" | "right" | "bilateral" | "none";
  description: string;
  studyDate: string;
  priority: "routine" | "urgent" | "stat";
  report?: ReportSeed;
};

const studies: StudySeed[] = [
  {
    accession: "ACC-2026-0001",
    patientName: "Test Patient 01",
    patientMrn: "DEMO-0001",
    patientSex: "F",
    patientDob: "1968-04-12",
    modality: "CR",
    bodyPart: "Knee",
    laterality: "left",
    description: "XR LEFT KNEE 3 VIEWS",
    studyDate: "2026-12-16T09:15:00Z",
    priority: "routine",
    report: {
      status: "draft",
      sections: {
        clinicalHistory: "Left knee pain for three months, worse on stairs.",
        technique: "AP, lateral and oblique views of the left knee.",
        findings:
          "Mild narrowing of the medial joint space with small marginal osteophytes. No fracture. No joint effusion.",
        impression: "",
      },
      keyImages: [{ file: "acc-0001-1.jpg", caption: "Medial joint space narrowing" }],
    },
  },
  {
    accession: "ACC-2026-0002",
    patientName: "Test Patient 02",
    patientMrn: "DEMO-0002",
    patientSex: "M",
    patientDob: "1955-09-30",
    modality: "CR",
    bodyPart: "Chest",
    laterality: "none",
    description: "XR CHEST PA AND LATERAL",
    studyDate: "2026-12-15T14:40:00Z",
    priority: "urgent",
    report: {
      status: "signed",
      sections: {
        clinicalHistory: "Cough and low-grade fever for one week.",
        technique: "PA and lateral views of the chest.",
        findings:
          "The lungs are clear. No pleural effusion or pneumothorax. Heart size is normal. No acute bony abnormality.",
        impression: "No acute cardiopulmonary abnormality.",
      },
      keyImages: [],
    },
  },
  {
    accession: "ACC-2026-0003",
    patientName: "Test Patient 03",
    patientMrn: "DEMO-0003",
    patientSex: "M",
    patientDob: "1979-01-22",
    modality: "CT",
    bodyPart: "Head",
    laterality: "none",
    description: "CT HEAD WITHOUT CONTRAST",
    studyDate: "2026-12-17T07:05:00Z",
    priority: "stat",
  },
  {
    accession: "ACC-2026-0004",
    patientName: "Test Patient 04",
    patientMrn: "DEMO-0004",
    patientSex: "F",
    patientDob: "1990-06-03",
    modality: "CR",
    bodyPart: "Hand",
    laterality: "right",
    description: "XR RIGHT HAND 3 VIEWS",
    studyDate: "2026-12-14T16:20:00Z",
    priority: "routine",
  },
  {
    accession: "ACC-2026-0005",
    patientName: "Test Patient 05",
    patientMrn: "DEMO-0005",
    patientSex: "M",
    patientDob: "1985-11-18",
    modality: "MR",
    bodyPart: "Knee",
    laterality: "right",
    description: "MR RIGHT KNEE WITHOUT CONTRAST",
    studyDate: "2026-12-13T12:00:00Z",
    priority: "routine",
  },
  {
    accession: "ACC-2026-0006",
    patientName: "Test Patient 06",
    patientMrn: "DEMO-0006",
    patientSex: "F",
    patientDob: "1972-02-27",
    modality: "US",
    bodyPart: "Abdomen",
    laterality: "none",
    description: "US ABDOMEN COMPLETE",
    studyDate: "2026-12-16T11:30:00Z",
    priority: "routine",
  },
  {
    accession: "ACC-2026-0007",
    patientName: "Test Patient 07",
    patientMrn: "DEMO-0007",
    patientSex: "O",
    patientDob: "1960-08-09",
    modality: "CT",
    bodyPart: "Chest",
    laterality: "none",
    description: "CT CHEST WITH CONTRAST",
    studyDate: "2026-12-17T10:20:00Z",
    priority: "urgent",
    report: {
      status: "draft",
      sections: {
        clinicalHistory: "Shortness of breath. Rule out pulmonary embolism.",
        technique: "Axial CT of the chest after intravenous contrast.",
        findings:
          "No filling defect in the main or lobar pulmonary arteries. Small bilateral pleural effusions. Scattered subsegmental atelectasis at both lung bases.",
        impression: "No central pulmonary embolism. Small bilateral pleural effusions.",
      },
      keyImages: [
        { file: "acc-0007-2.jpg", caption: "Bilateral pleural effusions" },
        { file: "acc-0007-1.jpg", caption: "Clear upper lobes at the level of the carina" },
      ],
    },
  },
  {
    accession: "ACC-2026-0008",
    patientName: "Test Patient 08",
    patientMrn: "DEMO-0008",
    patientSex: "M",
    patientDob: "1949-12-01",
    modality: "CR",
    bodyPart: "Shoulder",
    laterality: "left",
    description: "XR LEFT SHOULDER 2 VIEWS",
    studyDate: "2026-12-12T08:45:00Z",
    priority: "routine",
  },
  {
    accession: "ACC-2026-0009",
    patientName: "Test Patient 09",
    patientMrn: "DEMO-0009",
    patientSex: "F",
    patientDob: "2001-03-14",
    modality: "MR",
    bodyPart: "Brain",
    laterality: "none",
    description: "MR BRAIN WITHOUT CONTRAST",
    studyDate: "2026-12-11T15:10:00Z",
    priority: "routine",
  },
  {
    accession: "ACC-2026-0010",
    patientName: "Test Patient 10",
    patientMrn: "DEMO-0010",
    patientSex: "F",
    patientDob: "1938-07-21",
    modality: "CR",
    bodyPart: "Hips",
    laterality: "bilateral",
    description: "XR BILATERAL HIPS",
    studyDate: "2026-12-10T10:00:00Z",
    priority: "routine",
  },
];

function text(value: string) {
  return value ? [{ type: "text", text: value }] : undefined;
}

function section(title: string, body: string) {
  return [
    { type: "heading", attrs: { level: 2 }, content: text(title) },
    { type: "paragraph", ...(body && { content: text(body) }) },
  ];
}

function reportDocument(report: ReportSeed, imageIds: Map<string, string>) {
  const figures = report.keyImages.map(({ file, caption }) => {
    const imageId = imageIds.get(file);
    if (!imageId) throw new Error(`Seed key image ${file} is not an image of this study`);

    return { type: "keyImage", attrs: { imageId, caption } };
  });

  return {
    type: "doc",
    content: [
      ...section("Clinical history", report.sections.clinicalHistory),
      ...section("Technique", report.sections.technique),
      ...section("Findings", report.sections.findings),
      ...figures,
      ...section("Impression", report.sections.impression),
    ],
  };
}

export async function seed(): Promise<boolean> {
  if ((await prisma.study.count()) > 0) return false;

  for (const { report, patientDob, studyDate, ...study } of studies) {
    const images = seedImages.filter((image) => image.accession === study.accession);
    const created = await prisma.study.create({
      data: {
        ...study,
        patientDob: new Date(patientDob),
        studyDate: new Date(studyDate),
        images: {
          create: images.map((image, index) => ({
            url: `/images/${image.file}`,
            label: image.label,
            width: image.width,
            height: image.height,
            sortOrder: index + 1,
          })),
        },
      },
      include: { images: true },
    });

    if (!report) continue;

    const imageIds = new Map(
      created.images.map((image) => [image.url.replace("/images/", ""), image.id]),
    );
    const signed = report.status === "signed";
    await prisma.report.create({
      data: {
        studyId: created.id,
        status: report.status,
        content: reportDocument(report, imageIds),
        signedAt: signed ? new Date(Date.parse(studyDate) + 2 * 60 * 60 * 1000) : null,
        signedBy: signed ? SIGNER_NAME : null,
      },
    });
  }

  return true;
}

if (import.meta.main) {
  try {
    const seeded = await seed();
    console.log(seeded ? "Seeded demo studies." : "Studies already present, seed skipped.");
  } finally {
    await prisma.$disconnect();
  }
}
