import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COMPARE_FINGERPRINT_Y,
  createDriftNeighbor,
  DOCUMENT_DRIFT_ITEM,
  getDriftPageBottomY,
  getDriftPageTopY,
  getDriftSlotDiagnostic,
  getDriftStrokeHalf,
} from "../DocumentDriftTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DocumentRegionDriftCheck.schema";

type CaptionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildUpperSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<{
    fieldPath: readonly [string, string];
    text: string;
    x: number;
    y: number;
    width: number;
    fontSize: 12 | 14 | 18;
    maxLines: number;
    bottomY: number;
    pageSide: "saved" | "current";
  }>,
): WrappedTextSlot {
  const isCurrent = spec.pageSide === "current";
  return {
    ...getStockLabelSlot(
      theme,
      DOCUMENT_DRIFT_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, spec.bottomY),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor(`page.${spec.pageSide}`, "sketch.box"),
      motionNeighbor: createDriftNeighbor(
        isCurrent ? "page.current" : "drift.scene",
        isCurrent ? "motion.travel" : "motion.reveal",
      ),
      includeTravel: isCurrent,
      includeReveal: true,
    }),
  };
}

function _buildGeometryFooterSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const top = Math.max(
    getDriftPageBottomY(input, theme, "saved"),
    getDriftPageBottomY(input, theme, "current"),
    COMPARE_FINGERPRINT_Y + getDriftStrokeHalf(theme, "emphasis"),
  );
  return {
    ...getStockLabelSlot(
      theme,
      DOCUMENT_DRIFT_ITEM,
      ["labels", "geometry"],
      input.labels.geometry,
      52,
      560,
      856,
      14,
      2,
    ),
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor("page.current", "sketch.box"),
      shapeNeighbor: createDriftNeighbor(
        "comparison.fingerprintStroke",
        "sketch.shape",
      ),
      motionNeighbor: createDriftNeighbor("drift.scene", "motion.reveal"),
      includeTravel: true,
      includeReveal: true,
    }),
  };
}

function _buildColumnHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  savedTop: number,
  currentTop: number,
): WrappedTextSlot[] {
  const specs = [
    [["copy", "source"], input.copy.source, 52, 90, 12, savedTop, "saved"],
    [["copy", "result"], input.copy.result, 508, 90, 12, currentTop, "current"],
    [["labels", "saved"], input.labels.saved, 52, 140, 14, savedTop, "saved"],
    [
      ["labels", "current"],
      input.labels.current,
      508,
      140,
      14,
      currentTop,
      "current",
    ],
  ] as const;
  return specs.map(([fieldPath, text, x, y, fontSize, bottomY, pageSide]) => {
    return _buildUpperSlot(theme, {
      fieldPath,
      text,
      x,
      y,
      width: 400,
      fontSize,
      maxLines: 3,
      bottomY,
      pageSide,
    });
  });
}

/**
 * Declares `copy.context`, `copy.source`, `copy.result`, `labels.saved`,
 * `labels.current`, and `labels.geometry` for `getDocumentDriftTextSlots`.
 */
export function getDocumentDriftCaptionSlots({
  input,
  theme,
}: Readonly<CaptionSlotsOptions>): WrappedTextSlot[] {
  const savedTop = getDriftPageTopY(input, theme, "saved");
  const currentTop = getDriftPageTopY(input, theme, "current");
  return [
    _buildUpperSlot(theme, {
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      x: 52,
      y: 40,
      width: 856,
      fontSize: 18,
      maxLines: 2,
      bottomY: Math.min(savedTop, currentTop),
      pageSide: "current",
    }),
    ..._buildColumnHeadingSlots(input, theme, savedTop, currentTop),
    _buildGeometryFooterSlot(input, theme),
  ];
}
