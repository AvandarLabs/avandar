import { Stack } from "@mantine/core";
import { PdfAnnotationCanvas } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotationCanvas/PdfAnnotationCanvas";
import { PdfAnnotationToolbar } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotationToolbar";
import { useAnnotatedPdfExport } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/useAnnotatedPdfExport";
import { usePdfDashboardCapture } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/usePdfDashboardCapture";
import { PdfAnnotatorCaptureStatus } from "./PdfAnnotatorCaptureStatus";
import { PdfAnnotatorFooter } from "./PdfAnnotatorFooter";
import { usePdfAnnotationCanvasState } from "./usePdfAnnotationCanvasState";
import type { ReactNode } from "react";

type Props = {
  sourceElement: HTMLElement | undefined;
  filename: string;
  title: string;
  onClose: () => void;
  onBack: () => void;
  /** Called with the wall-clock duration after a successful export only. */
  onExported: (durationMs: number) => void;
};

const MAX_DISPLAY_WIDTH = 900;

function _getDisplaySize(baseCanvas: HTMLCanvasElement | null): {
  displayWidth: number;
  displayHeight: number;
} {
  if (!baseCanvas) {
    return { displayWidth: 800, displayHeight: 600 };
  }
  const displayWidth = Math.min(MAX_DISPLAY_WIDTH, baseCanvas.width / 2);
  const displayScale = displayWidth / baseCanvas.width;
  return { displayWidth, displayHeight: baseCanvas.height * displayScale };
}

type PdfAnnotatorState = {
  baseCanvas: HTMLCanvasElement | null | undefined;
  isCapturing: boolean;
  displayWidth: number;
  displayHeight: number;
  canvasState: ReturnType<typeof usePdfAnnotationCanvasState>;
  isExporting: boolean;
  exportPdf: () => Promise<void>;
};

function usePdfAnnotatorState(props: Props): PdfAnnotatorState {
  const { baseCanvas, isCapturing } = usePdfDashboardCapture(
    props.sourceElement,
  );
  const { displayWidth, displayHeight } = _getDisplaySize(baseCanvas ?? null);
  const canvasState = usePdfAnnotationCanvasState(
    baseCanvas ?? null,
    displayWidth,
  );
  const { isExporting, exportPdf } = useAnnotatedPdfExport({
    sourceElement: props.sourceElement,
    overlayRef: canvasState.overlayRef,
    filename: props.filename,
    title: props.title,
    onClose: props.onClose,
    onExported: props.onExported,
  });
  return {
    baseCanvas,
    isCapturing,
    displayWidth,
    displayHeight,
    canvasState,
    isExporting,
    exportPdf,
  };
}

/** Provides drawing and text annotations over a captured dashboard image. */
export function PdfAnnotator(props: Props): ReactNode {
  const state = usePdfAnnotatorState(props);
  const { canvasState } = state;

  if (state.isCapturing || !state.baseCanvas) {
    return (
      <PdfAnnotatorCaptureStatus
        isCapturing={state.isCapturing}
        onBack={props.onBack}
      />
    );
  }
  return (
    <Stack gap="sm">
      <PdfAnnotationToolbar
        tool={canvasState.tool}
        color={canvasState.color}
        roughness={canvasState.roughness}
        strokeWidth={canvasState.strokeWidth}
        hasStrokes={canvasState.hasStrokes}
        onToolChange={canvasState.setTool}
        onColorChange={canvasState.setColor}
        onRoughnessChange={canvasState.setRoughness}
        onStrokeWidthChange={canvasState.setStrokeWidth}
        onUndo={canvasState.onUndo}
        onClear={canvasState.onClear}
      />
      <PdfAnnotationCanvas
        baseCanvas={state.baseCanvas}
        displayWidth={state.displayWidth}
        displayHeight={state.displayHeight}
        tool={canvasState.tool}
        overlayRef={canvasState.overlayRef}
        onPointerDown={canvasState.onPointerDown}
        onPointerMove={canvasState.onPointerMove}
        onPointerUp={canvasState.onPointerUp}
      />
      <PdfAnnotatorFooter
        isExporting={state.isExporting}
        onBack={props.onBack}
        onClose={props.onClose}
        onExportPdf={state.exportPdf}
      />
    </Stack>
  );
}
