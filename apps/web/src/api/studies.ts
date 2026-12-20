import { useQuery } from "@tanstack/react-query";

import type { StudyListItem } from "@radpair/shared";

import { apiGet } from "./client.ts";

export type StudyImage = {
  id: string;
  url: string;
  label: string;
  width: number;
  height: number;
};

export type StudyDetail = Omit<StudyListItem, "reportStatus" | "updatedAt"> & {
  images: StudyImage[];
  report: {
    status: "draft" | "signed";
    content: unknown;
    version: number;
    updatedAt: string;
    signedAt: string | null;
    signedBy: string | null;
  } | null;
};

export function useStudy(id: string) {
  return useQuery({
    queryKey: ["studies", id],
    queryFn: () => apiGet<StudyDetail>(`/api/studies/${encodeURIComponent(id)}`),
    retry: 1,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useStudies() {
  return useQuery({
    queryKey: ["studies"],
    queryFn: () => apiGet<StudyListItem[]>("/api/studies"),
    // One retry keeps the skeleton short when the API is down; the error state has a Retry button.
    retry: 1,
  });
}
