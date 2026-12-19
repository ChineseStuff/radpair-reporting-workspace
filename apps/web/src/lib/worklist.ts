import type { StudyListItem } from "@radpair/shared";

export const statusFilters = ["all", "unread", "draft", "signed"] as const;
export type StatusFilter = (typeof statusFilters)[number];

export function parseStatusFilter(value: string | null): StatusFilter {
  return statusFilters.find((filter) => filter === value) ?? "all";
}

export function countByStatus(studies: StudyListItem[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    all: studies.length,
    unread: 0,
    draft: 0,
    signed: 0,
  };
  for (const { reportStatus } of studies) counts[reportStatus] += 1;

  return counts;
}

export function filterByStatus(studies: StudyListItem[], filter: StatusFilter): StudyListItem[] {
  return filter === "all" ? studies : studies.filter(({ reportStatus }) => reportStatus === filter);
}
