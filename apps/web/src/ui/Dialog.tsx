import * as Primitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils.ts";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

const contentVariants = cva("fixed z-50 outline-none", {
  variants: {
    // `plain`: the caller positions it (the full-screen image lightbox).
    // `card`: a centred panel for confirmations and choices.
    layout: {
      plain: "",
      card: "top-1/2 left-1/2 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-md border border-border bg-surface p-5 text-text shadow-md",
    },
  },
  defaultVariants: { layout: "plain" },
});

export function DialogContent({
  className,
  layout,
  ...props
}: ComponentProps<typeof Primitive.Content> & VariantProps<typeof contentVariants>) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-40 bg-viewer-bg/80" />
      <Primitive.Content className={cn(contentVariants({ layout }), className)} {...props} />
    </Primitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof Primitive.Title>) {
  return <Primitive.Title className={cn("text-lg font-semibold", className)} {...props} />;
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof Primitive.Description>) {
  return <Primitive.Description className={cn("text-sm text-text-muted", className)} {...props} />;
}

/** Action row at the bottom of a card dialog; stacks on narrow screens. */
export function DialogActions({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-wrap justify-end gap-2", className)} {...props} />;
}
