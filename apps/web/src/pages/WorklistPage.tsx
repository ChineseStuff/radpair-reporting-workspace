import { Inbox } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router";

import type { Priority, StudyListItem } from "@radpair/shared";

import { useStudies } from "../api/studies.ts";
import { formatDateTime } from "../lib/format.ts";
import { statusLabels } from "../lib/status.ts";
import {
  countByStatus,
  filterByStatus,
  parseStatusFilter,
  statusFilters,
  type StatusFilter,
} from "../lib/worklist.ts";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { StatusBadge } from "../ui/StatusBadge.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/Tabs.tsx";

const priorityClass: Record<Priority, string> = {
  routine: "text-text-muted",
  urgent: "font-medium text-priority-urgent",
  stat: "font-medium text-priority-stat",
};

const filterLabels: Record<StatusFilter, string> = { all: "All", ...statusLabels };

const columns = [
  { label: "Patient", className: "w-44" },
  { label: "Accession", className: "w-36" },
  { label: "Study", className: "" },
  { label: "Modality", className: "w-24 text-center" },
  { label: "Date", className: "w-40" },
  { label: "Priority", className: "w-24 text-center" },
  { label: "Status", className: "w-28 text-center" },
];

const cell = "px-3 py-2";

export function WorklistPage() {
  const { data: studies, isPending, error, refetch, isRefetching } = useStudies();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseStatusFilter(searchParams.get("status"));
  const counts = studies && countByStatus(studies);

  function selectFilter(next: string) {
    setSearchParams(next === "all" ? {} : { status: next });
  }

  return (
    <main className="mx-auto flex h-dvh max-w-6xl flex-col p-6">
      <h1 className="mb-4 shrink-0 text-xl font-semibold">Worklist</h1>

      {error && !studies ? (
        <div className="rounded-md border border-border bg-surface">
          <ErrorState
            title="Could not load the worklist"
            message={error.message}
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </div>
      ) : (
        <Tabs value={filter} onValueChange={selectFilter}>
          <TabsList aria-label="Filter studies by report status">
            {statusFilters.map((value) => (
              <TabsTrigger key={value} value={value}>
                {filterLabels[value]}
                {counts && (
                  <span className="text-xs text-text-muted tabular-nums">{counts[value]}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value={filter} className="flex min-h-0 flex-col">
            <div className="scrollbar-stable scroll-pt-10 overflow-auto rounded-md border border-border bg-surface-muted">
              <div className="bg-surface">
                {isPending ? (
                  <WorklistSkeleton />
                ) : (
                  <StudyTable
                    studies={filterByStatus(studies, filter)}
                    filter={filter}
                    onShowAll={() => selectFilter("all")}
                  />
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </main>
  );
}

function moveRowFocus(event: KeyboardEvent<HTMLTableSectionElement>) {
  const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a")];
  const current = links.indexOf(document.activeElement as HTMLAnchorElement);
  const target = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    Home: 0,
    End: links.length - 1,
  }[event.key];
  if (current === -1 || target === undefined) return;

  event.preventDefault();
  links[Math.min(Math.max(target, 0), links.length - 1)]?.focus();
}

type StudyTableProps = { studies: StudyListItem[]; filter: StatusFilter; onShowAll: () => void };

function StudyTable({ studies, filter, onShowAll }: StudyTableProps) {
  if (studies.length === 0) {
    return filter === "all" ? (
      <EmptyState icon={Inbox} title="No studies yet">
        Studies will appear here as soon as they are available.
      </EmptyState>
    ) : (
      <EmptyState
        icon={Inbox}
        title={`No ${statusLabels[filter].toLowerCase()} studies`}
        action={
          <Button variant="secondary" onClick={onShowAll}>
            Show all studies
          </Button>
        }
      >
        There are no studies with this status right now.
      </EmptyState>
    );
  }

  return (
    <table className="w-full min-w-5xl table-fixed text-left text-sm">
      <thead className="text-text-muted">
        <tr>
          {columns.map(({ label, className }) => (
            <th
              key={label}
              scope="col"
              className={`sticky top-0 z-10 bg-surface-muted px-3 py-2 font-medium ${className}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody onKeyDown={moveRowFocus}>
        {studies.map((study) => (
          <tr
            key={study.id}
            className="relative border-t border-border bg-surface transition-colors duration-150 ease-out hover:bg-surface-muted motion-reduce:transition-none"
          >
            <td className={cell}>
              <Link
                to={`/studies/${study.id}`}
                state={{ worklistSearch: filter === "all" ? "" : `?status=${filter}` }}
                className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-primary focus-visible:after:ring-inset"
              >
                {study.patientName}
              </Link>
              <div className="text-xs text-text-muted tabular-nums">{study.patientMrn}</div>
            </td>
            <td className={`${cell} tabular-nums`}>{study.accession}</td>
            <td className={`${cell} truncate`} title={study.description}>
              {study.description}
            </td>
            <td className={`${cell} text-center`}>{study.modality}</td>
            <td className={`${cell} tabular-nums`}>{formatDateTime(study.studyDate)}</td>
            <td className={`${cell} text-center uppercase ${priorityClass[study.priority]}`}>
              {study.priority}
            </td>
            <td className={`${cell} text-center`}>
              <StatusBadge status={study.reportStatus} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WorklistSkeleton() {
  return (
    <div role="status" aria-label="Loading studies" className="divide-y divide-border">
      <div className="bg-surface-muted px-3 py-3">
        <Skeleton className="h-4 w-48" />
      </div>
      {Array.from({ length: 8 }, (_, row) => (
        <div key={row} className="flex items-center gap-4 px-3 py-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-48 grow" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  );
}
