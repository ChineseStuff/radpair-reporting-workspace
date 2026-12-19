import type { ReportStatus } from "@radpair/shared";

const styles: Record<ReportStatus, { label: string; className: string }> = {
  unread: { label: "Unread", className: "border-status-unread text-status-unread" },
  draft: { label: "Draft", className: "border-status-draft text-status-draft" },
  signed: { label: "Signed", className: "border-status-signed text-status-signed" },
};

/** Status is always shown with a label, never by colour alone. */
export function StatusBadge({ status }: { status: ReportStatus }) {
  const { label, className } = styles[status];

  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
