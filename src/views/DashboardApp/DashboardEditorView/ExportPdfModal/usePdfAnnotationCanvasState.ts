import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import rough from "roughjs";
import { drawPdfAnnotationStroke } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/drawPdfAnnotationStroke";
import type {
  PdfAnnotationStroke,
  PdfAnnotationTool,
} from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotation";
import type { RefObject } from "react";

type DrawingSettings = {
  tool: PdfAnnotationTool;
  color: string;
  roughness: number;
  strokeWidth: number;
};

function _drawOverlayCanvas({
  overlay,
  strokes,
  draft,
}: {
  overlay: HTMLCanvasElement;
  strokes: readonly PdfAnnotationStroke[];
  draft: PdfAnnotationStroke | null;
}): void {
  const context = overlay.getContext("2d");
  if (!context) {
    return;
  }
  context.clearRect(0, 0, overlay.width, overlay.height);
  const roughCanvas = rough.canvas(overlay);
  strokes.forEach((stroke) => {
    drawPdfAnnotationStroke(context, roughCanvas, stroke);
  });
  if (draft) {
    drawPdfAnnotationStroke(context, roughCanvas, draft);
  }
}

function _toCanvasPoint({
  event,
  baseCanvas,
}: {
  event: React.PointerEvent<HTMLCanvasElement>;
  baseCanvas: HTMLCanvasElement | null;
}): [number, number] {
  const rect = event.currentTarget.getBoundingClientRect();
  const canvasWidth = baseCanvas?.width ?? 0;
  const canvasHeight = baseCanvas?.height ?? 0;
  return [
    ((event.clientX - rect.left) / rect.width) * canvasWidth,
    ((event.clientY - rect.top) / rect.height) * canvasHeight,
  ];
}

function _createDraftStroke({
  settings,
  point,
}: {
  settings: DrawingSettings;
  point: [number, number];
}): PdfAnnotationStroke | null {
  const seed = Math.floor(Math.random() * 100000);
  if (settings.tool === "freehand") {
    return {
      kind: "freehand",
      points: [point],
      color: settings.color,
      roughness: settings.roughness,
      strokeWidth: settings.strokeWidth,
      seed,
    };
  }
  if (settings.tool === "arrow") {
    return {
      kind: "arrow",
      from: point,
      to: point,
      color: settings.color,
      roughness: settings.roughness,
      strokeWidth: settings.strokeWidth,
      seed,
    };
  }
  return null;
}

type PointerHandlerOptions = {
  baseCanvas: HTMLCanvasElement | null;
  displayWidth: number;
  overlayRef: RefObject<HTMLCanvasElement | null>;
  draftRef: RefObject<PdfAnnotationStroke | null>;
  strokes: readonly PdfAnnotationStroke[];
  settings: DrawingSettings;
  setStrokes: React.Dispatch<
    React.SetStateAction<readonly PdfAnnotationStroke[]>
  >;
};

function usePointerDownHandler({
  options,
  redrawDraft,
}: {
  options: PointerHandlerOptions;
  redrawDraft: () => void;
}): (event: React.PointerEvent<HTMLCanvasElement>) => void {
  const { t } = useLingui();
  const { baseCanvas, displayWidth, draftRef, setStrokes, settings } = options;
  return useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>): void => {
      if (!baseCanvas) {
        return;
      }
      const point = _toCanvasPoint({ event, baseCanvas });
      const draft = _createDraftStroke({ settings, point });
      if (draft) {
        draftRef.current = draft;
        event.currentTarget.setPointerCapture(event.pointerId);
        redrawDraft();
        return;
      }
      const text = window.prompt(t`Annotation text:`);
      if (!text) {
        return;
      }
      setStrokes((prevStrokes) => {
        return [
          ...prevStrokes,
          {
            kind: "text",
            at: point,
            text,
            color: settings.color,
            // Scale font with the captured canvas so it reads at PDF size.
            fontSize: Math.round((baseCanvas.width / displayWidth) * 18),
          },
        ];
      });
    },
    [baseCanvas, displayWidth, draftRef, redrawDraft, setStrokes, settings, t],
  );
}

type AnnotationPointerHandlers = Pick<
  PdfAnnotationCanvasState,
  "onPointerDown" | "onPointerMove" | "onPointerUp"
>;

/** Releases the pointer capture, ignoring the error when capture was lost. */
function _releasePointerCapture(
  event: React.PointerEvent<HTMLCanvasElement>,
): void {
  try {
    event.currentTarget.releasePointerCapture(event.pointerId);
  } catch {
    // Ignore release errors when capture was already lost.
  }
}

function useAnnotationPointerHandlers(
  options: PointerHandlerOptions,
): AnnotationPointerHandlers {
  const { baseCanvas, overlayRef, draftRef, strokes, setStrokes } = options;
  const redrawDraft = useCallback((): void => {
    if (overlayRef.current && baseCanvas) {
      _drawOverlayCanvas({
        overlay: overlayRef.current,
        strokes,
        draft: draftRef.current,
      });
    }
  }, [baseCanvas, draftRef, overlayRef, strokes]);
  const onPointerDown = usePointerDownHandler({ options, redrawDraft });
  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>): void => {
      if (!draftRef.current) {
        return;
      }
      const point = _toCanvasPoint({ event, baseCanvas });
      if (draftRef.current.kind === "freehand") {
        draftRef.current.points.push(point);
      } else if (draftRef.current.kind === "arrow") {
        draftRef.current.to = point;
      }
      redrawDraft();
    },
    [baseCanvas, draftRef, redrawDraft],
  );
  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>): void => {
      if (!draftRef.current) {
        return;
      }
      const finished = draftRef.current;
      draftRef.current = null;
      _releasePointerCapture(event);
      setStrokes((prevStrokes) => {
        return [...prevStrokes, finished];
      });
    },
    [draftRef, setStrokes],
  );
  return { onPointerDown, onPointerMove, onPointerUp };
}

function useRenderAnnotationOverlay({
  baseCanvas,
  overlayRef,
  draftRef,
  strokes,
}: {
  baseCanvas: HTMLCanvasElement | null;
  overlayRef: RefObject<HTMLCanvasElement | null>;
  draftRef: RefObject<PdfAnnotationStroke | null>;
  strokes: readonly PdfAnnotationStroke[];
}): void {
  useEffect(
    function renderAnnotationStrokes() {
      if (!baseCanvas || !overlayRef.current) {
        return;
      }
      overlayRef.current.width = baseCanvas.width;
      overlayRef.current.height = baseCanvas.height;
      _drawOverlayCanvas({
        overlay: overlayRef.current,
        strokes,
        draft: draftRef.current,
      });
    },
    [baseCanvas, draftRef, overlayRef, strokes],
  );
}

/** Tool settings, overlay ref, and handlers for the PDF annotation canvas. */
export type PdfAnnotationCanvasState = {
  tool: PdfAnnotationTool;
  color: string;
  roughness: number;
  strokeWidth: number;
  hasStrokes: boolean;
  overlayRef: RefObject<HTMLCanvasElement | null>;
  setTool: (tool: PdfAnnotationTool) => void;
  setColor: (color: string) => void;
  setRoughness: (roughness: number) => void;
  setStrokeWidth: (strokeWidth: number) => void;
  onPointerDown: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onUndo: () => void;
  onClear: () => void;
};

/** Manages annotation tool settings, stroke history, and canvas drawing. */
export function usePdfAnnotationCanvasState(
  baseCanvas: HTMLCanvasElement | null,
  displayWidth: number,
): PdfAnnotationCanvasState {
  const [tool, setTool] = useState<PdfAnnotationTool>("freehand");
  const [color, setColor] = useState("#1e3a8a");
  const [roughness, setRoughness] = useState(1.5);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [strokes, setStrokes] = useState<readonly PdfAnnotationStroke[]>([]);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const draftRef = useRef<PdfAnnotationStroke | null>(null);
  useRenderAnnotationOverlay({ baseCanvas, overlayRef, draftRef, strokes });
  const pointerHandlers = useAnnotationPointerHandlers({
    baseCanvas,
    displayWidth,
    overlayRef,
    draftRef,
    strokes,
    settings: { tool, color, roughness, strokeWidth },
    setStrokes,
  });
  const onUndo = useCallback((): void => {
    setStrokes((prevStrokes) => {
      return prevStrokes.slice(0, -1);
    });
  }, []);
  const onClear = useCallback((): void => {
    setStrokes([]);
  }, []);
  return {
    tool,
    color,
    roughness,
    strokeWidth,
    hasStrokes: strokes.length > 0,
    overlayRef,
    setTool,
    setColor,
    setRoughness,
    setStrokeWidth,
    ...pointerHandlers,
    onUndo,
    onClear,
  };
}
