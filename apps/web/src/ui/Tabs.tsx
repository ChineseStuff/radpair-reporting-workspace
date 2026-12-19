import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils.ts";

export function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root className={cn("flex min-h-0 flex-col gap-4", className)} {...props} />;
}

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("flex shrink-0 gap-1 overflow-x-auto border-b border-border", className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        // The focus ring shows only after keyboard use (keyboard: variant), never after a click.
        "inline-flex items-center gap-2 rounded-t-sm border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-text-muted transition-colors duration-150 ease-out outline-none hover:text-text keyboard:focus:ring-2 keyboard:focus:ring-primary keyboard:focus:ring-inset data-[state=active]:border-primary data-[state=active]:text-text motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  // Radix makes the panel focusable by default; with no visible ring that is an invisible tab stop.
  return (
    <TabsPrimitive.Content tabIndex={-1} className={cn("outline-none", className)} {...props} />
  );
}
