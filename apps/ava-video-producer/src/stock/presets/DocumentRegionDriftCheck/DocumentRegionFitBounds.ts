import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { ComparisonTagsShared } from "./ComparisonTags/ComparisonTagsShared";
import {
  CURRENT_PAGE_ORIGINS,
  SAVED_PAGE_BOUNDS,
} from "./DocumentPageGeometry.constants";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";

const PAGE_HALF_STROKE = 0.5;
type Stroke = ResolvedVideoSemantic["stroke"];

function _getHeadingBounds({
  input,
  stroke,
}: Readonly<{ input: Input; stroke: Stroke }>) {
  const { y } = SAVED_PAGE_BOUNDS;
  const regionTop =
    y + input.saved.box[1] * 2 - (stroke.outline * stroke.scale) / 2;
  return {
    ...STOCK_TEXT_CANVAS,
    height: Math.max(0.01, Math.min(y - PAGE_HALF_STROKE, regionTop)),
  };
}

function _getPageBottom({
  input,
  stroke,
  side,
}: Readonly<{
  input: Input;
  stroke: Stroke;
  side: "saved" | "current";
}>): number {
  const { y } =
    side === "saved" ? SAVED_PAGE_BOUNDS : CURRENT_PAGE_ORIGINS.entering;
  const regionBottom =
    y + input.saved.box[3] * 2 + (stroke.outline * stroke.scale) / 2;
  return Math.max(
    y + SAVED_PAGE_BOUNDS.height + PAGE_HALF_STROKE,
    regionBottom,
  );
}

function _getFooterBounds({
  input,
  stroke,
}: Readonly<{ input: Input; stroke: Stroke }>) {
  const y = Math.max(
    _getPageBottom({ input, stroke, side: "current" }),
    ComparisonTagsShared.fingerprintY + (stroke.emphasis * stroke.scale) / 2,
  );
  return {
    ...STOCK_TEXT_CANVAS,
    y,
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - y),
  };
}

/** Page and comparison bands shared by the preset's text drawing sites. */
export const DocumentRegionFitBounds = {
  /**
   * Gives DocumentRegionDriftCheck's headings the band above the settled
   * pages, which share the same top edge.
   */
  getHeadingBounds: _getHeadingBounds,
  /** Sets the lower page edge for DocumentComparisonValue and the footer. */
  getPageBottom: _getPageBottom,
  /** Gives the geometry, ordinal and status captions their lower band. */
  getFooterBounds: _getFooterBounds,
};
