import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-md border border-border bg-surface p-3 text-sm text-text shadow-md",
          actionButton:
            "rounded-sm bg-primary px-3 py-1 text-on-primary focus-visible:outline-2 focus-visible:outline-primary",
        },
      }}
    />
  );
}
