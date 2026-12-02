import type { Highlight } from "./PdfPagePreview";

/** Ceiling on the device pixel ratio the page bitmap is drawn at. */
const MAX_PIXEL_RATIO = 3;

type RenderedPageMetrics = {
  scale: number;
  widthPt: number;
  heightPt: number;
};

type RenderPdfPageInput = {
  file: File;
  pageIndex: number;
  width: number;
  highlights: readonly Highlight[] | undefined;
  getCanvas: () => HTMLCanvasElement | null;
  isCancelled: () => boolean;
};

function _paintHighlights(options: {
  context: CanvasRenderingContext2D;
  canvasHeight: number;
  highlights: readonly Highlight[];
  renderScale: number;
  pixelRatio: number;
}): void {
  const { context, canvasHeight, highlights, renderScale, pixelRatio } =
    options;
  highlights.forEach((highlight) => {
    // PDF y grows upward, canvas y grows downward, so flip and scale each box.
    const [x0, y0, x1, y1] = highlight.bbox;
    context.save();
    context.strokeStyle = highlight.isActive
      ? "rgba(34, 139, 230, 0.95)"
      : "rgba(34, 139, 230, 0.5)";
    context.fillStyle = highlight.isActive
      ? "rgba(34, 139, 230, 0.18)"
      : "rgba(34, 139, 230, 0.08)";
    context.lineWidth = (highlight.isActive ? 2 : 1) * pixelRatio;
    const boxX = x0 * renderScale;
    const boxY = canvasHeight - y1 * renderScale;
    const boxWidth = (x1 - x0) * renderScale;
    const boxHeight = (y1 - y0) * renderScale;
    context.fillRect(boxX, boxY, boxWidth, boxHeight);
    context.strokeRect(boxX, boxY, boxWidth, boxHeight);
    context.restore();
  });
}

async function _loadPdfDocForPreview(file: File): Promise<{
  getPage: (pageNumber: number) => Promise<{
    rotate: number;
    getViewport: (params: { scale: number; rotation: number }) => {
      width: number;
      height: number;
    };
    render: (params: {
      canvas: HTMLCanvasElement;
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
    }) => { promise: Promise<void> };
  }>;
  destroy: () => Promise<void>;
}> {
  const [pdfjs, { loadPdfDocument }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("@/workers/pdfSniff/loadPdfDocument/loadPdfDocument"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.mjs",
    import.meta.url,
  ).href;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return (await loadPdfDocument(bytes)) as unknown as ReturnType<
    typeof _loadPdfDocForPreview
  >;
}

/**
 * Dynamically loads pdf.js, renders one PDF page to the target canvas at
 * device pixel density, paints region highlights, and returns layout metrics.
 */
export async function renderPdfPageOnCanvas(
  input: RenderPdfPageInput,
): Promise<RenderedPageMetrics | undefined> {
  const doc = await _loadPdfDocForPreview(input.file);
  try {
    const page = await doc.getPage(input.pageIndex + 1);
    const unscaled = page.getViewport({ scale: 1, rotation: page.rotate });
    const scale = input.width / unscaled.width;
    const pixelRatio = Math.min(
      Math.max(globalThis.devicePixelRatio || 1, 1),
      MAX_PIXEL_RATIO,
    );
    const renderScale = scale * pixelRatio;
    const viewport = page.getViewport({
      scale: renderScale,
      rotation: page.rotate,
    });
    const canvas = input.getCanvas();
    if (input.isCancelled() || !canvas) {
      return undefined;
    }
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext("2d");
    if (!context) {
      return undefined;
    }
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    _paintHighlights({
      context,
      canvasHeight: canvas.height,
      highlights: input.highlights ?? [],
      renderScale,
      pixelRatio,
    });
    return { scale, widthPt: unscaled.width, heightPt: unscaled.height };
  } finally {
    await doc.destroy();
  }
}
