import { useLingui } from "@lingui/react/macro";
import { Box, Loader, Text } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import css from "./PdfPagePreview.module.css";
import { renderPdfPageOnCanvas } from "./renderPdfPageOnCanvas";
import type { BBox } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode, RefObject } from "react";

/** One box drawn over the rendered page. */
export type Highlight = {
  /** In PDF points. */
  bbox: BBox;
  /** Drawn more prominently, for the region currently being reviewed. */
  isActive?: boolean;
};

type Props = {
  file: File;
  /** Zero-based. */
  pageIndex: number;
  /** Drawn over the rendered page, in PDF points. */
  highlights?: readonly Highlight[];
  /** Rendered width in CSS pixels; height follows the page aspect ratio. */
  width?: number;
  /** Rendered scale, reported so an overlay can map clicks back to points. */
  onScaleChange?: (scale: number) => void;
  /** The page's unscaled size in PDF points, reported alongside the scale. */
  onPageSizeChange?: (size: { widthPt: number; heightPt: number }) => void;
};

type RenderStatus = "loading" | "ready" | "error";

type RenderAndNotifyOptions = {
  file: File;
  pageIndex: number;
  width: number;
  highlights: readonly Highlight[] | undefined;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  isCancelled: () => boolean;
  onScaleChange?: (scale: number) => void;
  onPageSizeChange?: (size: { widthPt: number; heightPt: number }) => void;
  setStatus: (status: RenderStatus) => void;
};

async function _renderAndNotify(
  options: RenderAndNotifyOptions,
): Promise<void> {
  options.setStatus("loading");
  try {
    const metrics = await renderPdfPageOnCanvas({
      file: options.file,
      pageIndex: options.pageIndex,
      width: options.width,
      highlights: options.highlights,
      getCanvas: () => {
        return options.canvasRef.current;
      },
      isCancelled: options.isCancelled,
    });
    if (!options.isCancelled() && metrics) {
      options.onScaleChange?.(metrics.scale);
      options.onPageSizeChange?.({
        widthPt: metrics.widthPt,
        heightPt: metrics.heightPt,
      });
      options.setStatus("ready");
    }
  } catch {
    if (!options.isCancelled()) {
      options.setStatus("error");
    }
  }
}

function usePdfPageRenderStatus({
  props,
  width,
  canvasRef,
}: {
  props: Readonly<Props>;
  width: number;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}): RenderStatus {
  const { file, pageIndex, highlights, onScaleChange, onPageSizeChange } =
    props;
  const [status, setStatus] = useState<RenderStatus>("loading");

  useEffect(
    function renderPdfPageToCanvas() {
      let isCancelled = false;
      void _renderAndNotify({
        file,
        pageIndex,
        width,
        highlights,
        canvasRef,
        isCancelled: () => {
          return isCancelled;
        },
        onScaleChange,
        onPageSizeChange,
        setStatus,
      });
      return () => {
        isCancelled = true;
      };
    },
    [
      canvasRef,
      file,
      pageIndex,
      highlights,
      width,
      onScaleChange,
      onPageSizeChange,
    ],
  );

  return status;
}

/**
 * Renders a single PDF page to a canvas and outlines the selected regions.
 * Callers should keep `highlights` and callbacks referentially stable so
 * parent renders do not re-parse the PDF document.
 */
export function PdfPagePreview(props: Readonly<Props>): ReactNode {
  const { width = 320 } = props;
  const { t } = useLingui();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const status = usePdfPageRenderStatus({ props, width, canvasRef });

  return (
    <Box pos="relative" w={width}>
      <canvas
        ref={canvasRef}
        className={css.canvas}
        aria-label={t`PDF page ${props.pageIndex + 1}`}
      />
      {status === "loading" ? (
        <Loader size="sm" pos="absolute" top={8} left={8} />
      ) : null}
      {status === "error" ? (
        <Text size="xs" c="dimmed">
          {t`Could not render this page.`}
        </Text>
      ) : null}
    </Box>
  );
}
