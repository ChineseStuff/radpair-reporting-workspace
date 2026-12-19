import { useQuery } from "@tanstack/react-query";

import type { StudyListItem } from "@radpair/shared";

import { apiGet } from "./client.ts";

export function useStudies() {
  return useQuery({
    queryKey: ["studies"],
    queryFn: () => apiGet<StudyListItem[]>("/api/studies"),
  });
}
