import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  CITATION_UNDERLINE_Y,
  createProvenanceNeighbor,
  FOCAL_LINK_SOURCE_LOCAL_X,
} from "../ProvenanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Unsupported geometry diagnostics shared across Provenance source slots. */
export type ProvenanceSourceDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/**
 * Resolves rough-box, rough-shape, and travel-easing diagnostics for one
 * source sheet slot in `getProvenanceSourceSlots`.
 */
export function getProvenanceSourceDiagnostic(
  theme: ResolvedVideoTheme,
  index: number,
  includeShape: boolean,
): ProvenanceSourceDiagnostic | undefined {
  const sheetNeighbor = createProvenanceNeighbor(
    `sources.${index}.sheet`,
    "sketch.box",
  );
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [sheetNeighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [
        createProvenanceNeighbor("citationUnderline", "sketch.shape"),
      ],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [sheetNeighbor],
  });
}

/**
 * Tightens the left clearance of a selected source sheet slot when
 * `FocalCitation`'s vertical stroke intrudes past the sheet edge.
 */
export function clampSelectedSourceLeft(
  bounds: StockTextRectangle,
  isSelected: boolean,
  hairlineHalf: number,
): StockTextRectangle {
  if (!isSelected) {
    return bounds;
  }
  const minLeft = FOCAL_LINK_SOURCE_LOCAL_X + hairlineHalf;
  if (minLeft <= bounds.x) {
    return bounds;
  }
  const right = bounds.x + bounds.width;
  return { ...bounds, x: minLeft, width: Math.max(0.01, right - minLeft) };
}

function _getLineEdge(
  line:
    | Readonly<{
        baseline: number;
        run: Parameters<typeof getTextBoundsFromRun>[0]["run"];
      }>
    | undefined,
  baseline: number,
  edge: "yMin" | "yMax",
  strokeDelta: number,
): number | undefined {
  if (!line || line.run.graphemes.length === 0) {
    return undefined;
  }
  return (
    getTextBoundsFromRun({
      run: line.run,
      anchor: "start",
      baseline,
    })[edge] + strokeDelta
  );
}

/**
 * Rejects selected-excerpt collisions with `CitationUnderline` by checking
 * line 0's actual stroked ink bottom and line 1's actual stroked ink top
 * against `[96 - hairlineHalf, 96 + hairlineHalf]`.
 */
export function applySelectedUnderlineBounds(
  slot: WrappedTextSlot,
  bounds: StockTextRectangle,
  hairlineHalf: number,
): StockTextRectangle {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return bounds;
  }
  const [line0, line1] = measured.value.layout.lines;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  const line0Bottom = _getLineEdge(line0, slot.y, "yMax", textStroke);
  const line1Top = line1
    ? _getLineEdge(
        line1,
        slot.y + line1.baseline - line0.baseline,
        "yMin",
        -textStroke,
      )
    : undefined;
  const underlineTop = CITATION_UNDERLINE_Y - hairlineHalf;
  const hitsLine0 = line0Bottom !== undefined && line0Bottom > underlineTop;
  const hitsLine1 =
    line1Top !== undefined && CITATION_UNDERLINE_Y + hairlineHalf > line1Top;
  if (!hitsLine0 && !hitsLine1) {
    return bounds;
  }
  const clampedBottom = Math.min(bounds.y + bounds.height, underlineTop);
  return { ...bounds, height: Math.max(0.01, clampedBottom - bounds.y) };
}
