import {
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

type Options = {
  x: number;
  width: number;
  tableHeight: number;
  radius: number;
  /** The face of the data role the column heading is set in. */
  dataFontId: VideoFontId;
};

/**
 * Top edge of the column focus frame. A curated heading's cap height reaches
 * above the legacy top, so under a curated face the frame starts one unit
 * higher and keeps the same bottom edge.
 */
const FOCUS_TOP = { legacy: 94, curated: 93 } as const;

/** Shares the column outline drawn by CapabilityFocus with CapabilityColumn. */
export function getCapabilityColumnFocusBox({
  x,
  width,
  tableHeight,
  radius,
  dataFontId,
}: Readonly<Options>): StockTextRectangle & { rx: number } {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Curated column titles reach above the Classic frame's top edge. */
  const isCurated = VIDEO_FONT_REGISTRY[dataFontId].source === "curated";
  const top = isCurated ? FOCUS_TOP.curated : FOCUS_TOP.legacy;
  const bottom = FOCUS_TOP.legacy + tableHeight + 82;
  return { x, y: top, width, height: bottom - top, rx: radius };
}

/** Base outline radius shared by CapabilityFocus and CapabilityColumn. */
export const CAPABILITY_FOCUS_CORNER = 7;
