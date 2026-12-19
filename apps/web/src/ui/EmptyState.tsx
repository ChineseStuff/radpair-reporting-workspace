import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  role?: "status" | "alert";
};

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  role = "status",
}: EmptyStateProps) {
  return (
    <div role={role} className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Icon className="size-8 text-text-muted" aria-hidden />
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <p className="max-w-md text-sm text-text-muted">{children}</p>}
      {action}
    </div>
  );
}
