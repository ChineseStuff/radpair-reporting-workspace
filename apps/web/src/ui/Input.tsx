import type { ComponentProps } from "react";

import { cn } from "../lib/utils.ts";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={cn(
        "min-w-0 rounded-sm border border-border bg-surface px-2 py-1 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className,
      )}
    />
  );
}
