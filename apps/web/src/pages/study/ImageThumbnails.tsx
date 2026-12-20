import { Check } from "lucide-react";

import type { StudyImage } from "../../api/studies.ts";
import { startImageDrag } from "../../editor/key-image-interactions.ts";
import { Button } from "../../ui/Button.tsx";
import { Tooltip } from "../../ui/Tooltip.tsx";

type Props = {
  images: StudyImage[];
  placed: readonly string[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onInsert?: (id: string) => void;
};

function InReportMark() {
  return (
    <>
      <span
        aria-hidden
        className="absolute top-1 left-1 grid size-5 place-items-center rounded-full bg-success text-on-primary shadow-sm"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <span className="sr-only">In report</span>
    </>
  );
}

export function ImageThumbnails({ images, placed, selectedId, onSelect, onInsert }: Props) {
  return (
    <ul aria-label="Thumbnails" className="flex min-w-0 gap-2 overflow-x-auto p-1">
      {images.map((image) => {
        const inserted = placed.includes(image.id.toLowerCase());
        const selected = selectedId === image.id;
        const onDragStart = onInsert
          ? (event: React.DragEvent) => startImageDrag(event.dataTransfer, image.id)
          : undefined;
        const preview = (
          <>
            <img src={image.url} alt="" draggable={false} className="h-14 w-full object-contain" />
            <span className="w-full truncate text-center text-xs" title={image.label}>
              {image.label}
            </span>
            {inserted && <InReportMark />}
          </>
        );

        return (
          <li key={image.id} className="grid w-32 shrink-0 content-start gap-1">
            <Tooltip content="Already in report" disabled={!inserted}>
              {onSelect ? (
                <Button
                  variant={selected ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={selected}
                  className="relative h-auto flex-col p-2"
                  draggable={Boolean(onInsert)}
                  onDragStart={onDragStart}
                  onClick={() => onSelect(image.id)}
                >
                  {preview}
                </Button>
              ) : (
                <figure
                  className="relative grid gap-1 rounded-sm bg-surface-muted p-2"
                  draggable={Boolean(onInsert)}
                  onDragStart={onDragStart}
                >
                  {preview}
                </figure>
              )}
            </Tooltip>
            {onInsert && (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Insert at cursor: ${image.label}`}
                onClick={() => onInsert(image.id)}
              >
                Insert at cursor
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
