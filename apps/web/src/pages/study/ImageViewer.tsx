import { ChevronLeft, ChevronRight, Expand, ImageOff, X } from "lucide-react";
import { useRef, useState } from "react";

import type { StudyImage } from "../../api/studies.ts";
import { Button } from "../../ui/Button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../../ui/Dialog.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { ImageThumbnails } from "./ImageThumbnails.tsx";

type Props = { images: StudyImage[]; placed: readonly string[]; onInsert?: (id: string) => void };

export function ImageViewer({ images, placed, onInsert }: Props) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const insertedFromDialog = useRef(false);
  const index = Math.min(selected, images.length - 1);
  const image = images[index];
  if (!image) return <EmptyState icon={ImageOff} title="No images for this study" />;

  function move(delta: number) {
    setSelected(Math.max(0, Math.min(index + delta, images.length - 1)));
  }

  return (
    <section
      aria-label="Study images"
      data-theme="dark"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto rounded-md border border-border bg-bg p-3 text-text"
    >
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <div className="relative min-h-48 min-w-0 flex-1 rounded-sm bg-surface">
          <img
            src={image.url}
            alt={image.label}
            width={image.width}
            height={image.height}
            className="absolute inset-0 size-full object-contain"
            onDoubleClick={() => setExpanded(true)}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">{image.label}</p>
          <DialogTrigger asChild>
            <Button variant="secondary" size="sm">
              <Expand aria-hidden className="size-4" />
              Expand image
            </Button>
          </DialogTrigger>
        </div>
        <DialogContent
          data-theme="dark"
          aria-describedby={undefined}
          className="inset-0 flex flex-col gap-3 bg-bg p-3 text-text"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
          onCloseAutoFocus={(event) => {
            if (insertedFromDialog.current) event.preventDefault();
            insertedFromDialog.current = false;
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-lg font-semibold">{image.label}</DialogTitle>
            <DialogClose asChild>
              <Button variant="secondary" size="sm" aria-label="Close image">
                <X aria-hidden className="size-4" />
              </Button>
            </DialogClose>
          </div>
          <img
            src={image.url}
            alt={image.label}
            width={image.width}
            height={image.height}
            className="min-h-0 w-full flex-1 object-contain"
          />
          <div className="flex items-center justify-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Previous image"
              disabled={index === 0}
              onClick={() => move(-1)}
            >
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <span aria-live="polite" className="text-sm tabular-nums">
              {index + 1} / {images.length}
            </span>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Next image"
              disabled={index === images.length - 1}
              onClick={() => move(1)}
            >
              <ChevronRight aria-hidden className="size-4" />
            </Button>
            {onInsert && (
              <Button
                size="sm"
                onClick={() => {
                  insertedFromDialog.current = true;
                  setExpanded(false);
                  onInsert(image.id);
                }}
              >
                Insert at cursor
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <ImageThumbnails
        images={images}
        selectedId={image.id}
        placed={placed}
        onSelect={(id) => setSelected(images.findIndex((item) => item.id === id))}
        onInsert={onInsert}
      />
    </section>
  );
}
