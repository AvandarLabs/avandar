import { useRef, useState } from "react";
import type { OverlayInteraction } from "./PdfRegionOverlay";
import type { BBox } from "@/workers/pdfSniff/pdfSniff.types";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";

/** A drag shorter than this in either axis is a click, not a selection. */
const MIN_DRAG_PX = 4;

/** A 2D point in either local CSS pixels or PDF points. */
export type PdfPoint = { x: number; y: number };

/** Live drag-box geometry in local CSS pixels. */
export type DragPreviewRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type Mapping = {
  rect: DOMRect | undefined;
  pageHeight: number;
  fallbackScale: number;
};

/**
 * CSS pixels per PDF point measured from the rendered surface, falling back
 * to layout scale when there is no measured rect (e.g. jsdom).
 */
function _pixelsPerPoint(options: Mapping): number {
  const measured = (options.rect?.height ?? 0) / options.pageHeight;
  return measured > 0 ? measured : options.fallbackScale;
}

function _cssToPdfPoint({
  point,
  mapping,
}: {
  point: PdfPoint;
  mapping: Mapping;
}): PdfPoint {
  const pixelsPerPoint = _pixelsPerPoint(mapping);
  return {
    x: point.x / pixelsPerPoint,
    y: mapping.pageHeight - point.y / pixelsPerPoint,
  };
}

/** Maps a PDF-space point to local CSS pixels for rendering axis markers. */
export function pdfPointToCss(point: PdfPoint, mapping: Mapping): PdfPoint {
  const pixelsPerPoint = _pixelsPerPoint(mapping);
  return {
    x: point.x * pixelsPerPoint,
    y: (mapping.pageHeight - point.y) * pixelsPerPoint,
  };
}

function _bboxFromDrag({
  start,
  end,
  mapping,
}: {
  start: PdfPoint;
  end: PdfPoint;
  mapping: Mapping;
}): BBox {
  const startPdf = _cssToPdfPoint({ point: start, mapping });
  const endPdf = _cssToPdfPoint({ point: end, mapping });
  return [
    Math.min(startPdf.x, endPdf.x),
    Math.min(startPdf.y, endPdf.y),
    Math.max(startPdf.x, endPdf.x),
    Math.max(startPdf.y, endPdf.y),
  ];
}

function _isClick({ start, end }: { start: PdfPoint; end: PdfPoint }): boolean {
  return (
    Math.abs(end.x - start.x) < MIN_DRAG_PX ||
    Math.abs(end.y - start.y) < MIN_DRAG_PX
  );
}

function _toLocalPoint({
  event,
  surface,
}: {
  event: ReactPointerEvent;
  surface: HTMLDivElement | null;
}): PdfPoint {
  const rect = surface?.getBoundingClientRect();
  return {
    x: event.clientX - (rect?.left ?? 0),
    y: event.clientY - (rect?.top ?? 0),
  };
}

type OverlayGestureInput = {
  scale: number;
  pageHeight: number;
  interaction: OverlayInteraction;
  onRegionDrawn: (bbox: BBox) => void;
  onPointPicked?: (point: PdfPoint) => void;
};

type OverlayGestureState = {
  surfaceRef: RefObject<HTMLDivElement | null>;
  preview: DragPreviewRect | undefined;
  getMapping: () => Mapping;
  onPointerDown: (event: ReactPointerEvent) => void;
  onPointerMove: (event: ReactPointerEvent) => void;
  onPointerUp: (event: ReactPointerEvent) => void;
};

type FinishPointerGestureOptions = {
  start: PdfPoint;
  end: PdfPoint;
  mapping: Mapping;
  interaction: OverlayInteraction;
  onRegionDrawn: (bbox: BBox) => void;
  onPointPicked?: (point: PdfPoint) => void;
};

function _finishPointerGesture(options: FinishPointerGestureOptions): void {
  const isClick = _isClick({ start: options.start, end: options.end });
  if (options.interaction === "pick") {
    if (isClick) {
      options.onPointPicked?.(
        _cssToPdfPoint({ point: options.end, mapping: options.mapping }),
      );
    }
    return;
  }
  if (!isClick) {
    options.onRegionDrawn(
      _bboxFromDrag({
        start: options.start,
        end: options.end,
        mapping: options.mapping,
      }),
    );
  }
}

function _toDragPreviewRect({
  start,
  current,
}: {
  start: PdfPoint;
  current: PdfPoint;
}): DragPreviewRect {
  return {
    left: Math.min(start.x, current.x),
    top: Math.min(start.y, current.y),
    width: Math.abs(current.x - start.x),
    height: Math.abs(current.y - start.y),
  };
}

/** The live drag box while a drag runs, from its start to the pointer. */
function _getDragPreview({
  start,
  event,
  surfaceRef,
}: {
  start: PdfPoint;
  event: ReactPointerEvent;
  surfaceRef: RefObject<HTMLDivElement | null>;
}): DragPreviewRect {
  return _toDragPreviewRect({
    start,
    current: _toLocalPoint({ event, surface: surfaceRef.current }),
  });
}

/** Pointer gesture handlers and PDF/CSS coordinate mapping for the overlay. */
export function usePdfRegionOverlayGesture(
  input: OverlayGestureInput,
): OverlayGestureState {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<PdfPoint | undefined>(undefined);
  const [preview, setPreview] = useState<DragPreviewRect>();

  const getMapping = (): Mapping => {
    return {
      rect: surfaceRef.current?.getBoundingClientRect(),
      pageHeight: input.pageHeight,
      fallbackScale: input.scale,
    };
  };

  return {
    surfaceRef,
    preview,
    getMapping,
    onPointerDown: (event) => {
      startRef.current = _toLocalPoint({ event, surface: surfaceRef.current });
      setPreview(undefined);
    },
    onPointerMove: (event) => {
      const start = startRef.current;
      if (!start || input.interaction === "pick") {
        return;
      }
      setPreview(_getDragPreview({ start, event, surfaceRef }));
    },
    onPointerUp: (event) => {
      const start = startRef.current;
      startRef.current = undefined;
      setPreview(undefined);
      if (start) {
        _finishPointerGesture({
          ...input,
          start,
          end: _toLocalPoint({ event, surface: surfaceRef.current }),
          mapping: getMapping(),
        });
      }
    },
  };
}
