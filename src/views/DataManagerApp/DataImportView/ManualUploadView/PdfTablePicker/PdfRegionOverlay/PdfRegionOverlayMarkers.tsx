import { Box } from "@mantine/core";
import css from "./PdfRegionOverlay.module.css";
import { pdfPointToCss } from "./usePdfRegionOverlayGesture";
import type {
  DragPreviewRect,
  PdfPoint,
} from "./usePdfRegionOverlayGesture";
import type { ReactNode } from "react";

type Props = {
  preview: DragPreviewRect | undefined;
  markers: readonly PdfPoint[];
  mapping: Parameters<typeof pdfPointToCss>[1];
};

/** Live drag selection rectangle and placed axis-calibration point markers. */
export function PdfRegionOverlayMarkers({
  preview,
  markers,
  mapping,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {preview ? (
        <Box
          pos="absolute"
          left={preview.left}
          top={preview.top}
          w={preview.width}
          h={preview.height}
          className={css.preview}
        />
      ) : null}
      {markers.map((point, index) => {
        const cssPoint = pdfPointToCss(point, mapping);
        return (
          <Box
            key={`${point.x}-${point.y}-${index}`}
            pos="absolute"
            left={cssPoint.x}
            top={cssPoint.y}
            className={css.marker}
            data-testid="pdf-axis-marker"
          />
        );
      })}
    </>
  );
}
