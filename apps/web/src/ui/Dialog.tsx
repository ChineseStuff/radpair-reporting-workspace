import * as Primitive from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils.ts";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogTitle = Primitive.Title;
export const DialogClose = Primitive.Close;

export function DialogContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-40 bg-viewer-bg/80" />
      <Primitive.Content className={cn("fixed z-50 outline-none", className)} {...props} />
    </Primitive.Portal>
  );
}
