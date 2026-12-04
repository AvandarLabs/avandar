import { useLingui } from "@lingui/react/macro";
import { Box } from "@mantine/core";
import css from "./PdfRegionOverlay.module.css";
import { PdfRegionOverlayMarkers } from "./PdfRegionOverlayMarkers";
import { usePdfRegionOverlayGesture } from "./usePdfRegionOverlayGesture";
import type { PdfPoint } from "./usePdfRegionOverlayGesture";
import type { BBox } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

/** How the overlay turns pointer events into PDF-space geometry. */
export type OverlayInteraction = "draw" | "pick";

type Props = {
  width: number;
  height: number;
  /** Layout pixels per PDF point, used only before the surface is laid out. */
  scale: number;
  /** Page height in PDF points, needed to flip the y axis. */
  pageHeight: number;
  /** `draw` selects a region; `pick` reports a single click as a PDF point. */
  interaction?: OverlayInteraction;
  /** Points already chosen, in PDF space, drawn as markers. */
  markers?: readonly PdfPoint[];
  onRegionDrawn: (bbox: BBox) => void;
  onPointPicked?: (point: PdfPoint) => void;
};

/**
 * Transparent drag surface sitting over the rendered page, turning pointer
 * gestures into PDF points so no other component has to flip the y axis.
 */
export function PdfRegionOverlay(props: Readonly<Props>): ReactNode {
  const { interaction = "draw", markers = [] } = props;
  const { t } = useLingui();
  const gesture = usePdfRegionOverlayGesture({
    scale: props.scale,
    pageHeight: props.pageHeight,
    interaction,
    onRegionDrawn: props.onRegionDrawn,
    onPointPicked: props.onPointPicked,
  });

  return (
    <Box
      ref={gesture.surfaceRef}
      data-testid="pdf-region-overlay"
      pos="absolute"
      top={0}
      left={0}
      w={props.width}
      h={props.height}
      className={css.surface}
      aria-label={
        interaction === "pick"
          ? t`Click a point on the axis`
          : t`Draw a region on the page`
      }
      onPointerDown={gesture.onPointerDown}
      onPointerMove={gesture.onPointerMove}
      onPointerUp={gesture.onPointerUp}
    >
      <PdfRegionOverlayMarkers
        preview={gesture.preview}
        markers={markers}
        mapping={gesture.getMapping()}
      />
    </Box>
  );
}
