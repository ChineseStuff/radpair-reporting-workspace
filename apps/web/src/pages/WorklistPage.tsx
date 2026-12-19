import type { Priority } from "@radpair/shared";

import { useStudies } from "../api/studies.ts";
import { formatDateTime } from "../lib/format.ts";
import { StatusBadge } from "../ui/StatusBadge.tsx";

const priorityClass: Record<Priority, string> = {
  routine: "text-text-muted",
  urgent: "font-medium text-priority-urgent",
  stat: "font-medium text-priority-stat",
};

export function WorklistPage() {
  const { data: studies, isPending, error } = useStudies();

  return (
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="mb-4 text-xl font-semibold">Worklist</h1>

      {isPending && <p className="text-text-muted">Loading studies…</p>}
      {error && <p className="text-danger">{error.message}</p>}

      {studies && (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Patient</th>
                <th className="px-3 py-2 font-medium">Accession</th>
                <th className="px-3 py-2 font-medium">Study</th>
                <th className="px-3 py-2 font-medium">Modality</th>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {studies.map((study) => (
                <tr key={study.id} className="border-t border-border">
                  <td className="px-3 py-3">
                    <div>{study.patientName}</div>
                    <div className="text-xs text-text-muted tabular-nums">{study.patientMrn}</div>
                  </td>
                  <td className="px-3 py-3 tabular-nums">{study.accession}</td>
                  <td className="px-3 py-3">{study.description}</td>
                  <td className="px-3 py-3">{study.modality}</td>
                  <td className="px-3 py-3 tabular-nums">{formatDateTime(study.studyDate)}</td>
                  <td className={`px-3 py-3 uppercase ${priorityClass[study.priority]}`}>
                    {study.priority}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={study.reportStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
