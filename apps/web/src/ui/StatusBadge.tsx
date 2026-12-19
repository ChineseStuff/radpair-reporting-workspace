import type { ReportStatus } from "@radpair/shared";

import { statusLabels } from "../lib/status.ts";
import { Badge } from "./Badge.tsx";

/** Status is always shown with a label, never by colour alone. */
export function StatusBadge({ status }: { status: ReportStatus }) {
  return (
    <Badge variant={status} className="w-20 justify-center">
      {statusLabels[status]}
    </Badge>
  );
}
