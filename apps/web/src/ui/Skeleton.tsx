import type { ComponentProps } from "react";

import { cn } from "../lib/utils.ts";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-sm bg-surface-muted motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
