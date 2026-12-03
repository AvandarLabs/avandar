import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { inferredLayoutMessage } from "../PdfGridReconstruction.controls";
import {
  createPdfGridNeighbor,
  PDF_GRID_ITEM,
  RESULT_HEADER_TOP_OUTER,
  SOURCE_PAGE_TOP_OUTER,
} from "../PdfGridTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfGridReconstruction.schema";

type HeadingSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getSourceHeadingSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["copy", "source"],
      input.copy.source,
      52,
      146,
      400,
      14,
      3,
    ),
    availableBounds: { x: 0, y: 0, width: 960, height: SOURCE_PAGE_TOP_OUTER },
  };
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      ...base,
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [createPdfGridNeighbor("sourcePage", "sketch.box")],
    };
  }
  if (input.signal === "ruling-lines" || input.signal === "whitespace") {
    const motionDiagnostic = getUncertifiedMotionEasingFromTheme({
      theme,
      kinds: ["reveal"],
      neighbors: [createPdfGridNeighbor("evidence", "motion.reveal.easing")],
    });
    if (motionDiagnostic) {
      return { ...base, ...motionDiagnostic };
    }
  }
  return base;
}

function _getResultHeadingSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["copy", "result"],
      input.copy.result,
      508,
      146,
      400,
      14,
      3,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: 960,
      height: RESULT_HEADER_TOP_OUTER,
    },
  };
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      ...base,
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [
        createPdfGridNeighbor("grid.result.headers", "sketch.box"),
      ],
    };
  }
  return base;
}

function _buildHeadingRelations(isWhitespace: boolean): StockTextNeighbors[] {
  const belowContext = isWhitespace
    ? ["evidenceLabel", "signal.inferredLayout", "copy.source", "copy.result"]
    : ["evidenceLabel", "copy.source", "copy.result"];
  const belowEvidence = isWhitespace
    ? ["signal.inferredLayout", "copy.source", "copy.result"]
    : ["copy.source", "copy.result"];
  const aboveColumnLabels = isWhitespace
    ? ["copy.context", "evidenceLabel", "signal.inferredLayout"]
    : ["copy.context", "evidenceLabel"];
  return [
    { slotId: "copy.context", below: belowContext },
    { slotId: "evidenceLabel", above: ["copy.context"], below: belowEvidence },
    ...(isWhitespace
      ? [
          {
            slotId: "signal.inferredLayout",
            above: ["copy.context", "evidenceLabel"],
            below: ["copy.source", "copy.result"],
          },
        ]
      : []),
    { slotId: "copy.source", above: aboveColumnLabels, right: ["copy.result"] },
    { slotId: "copy.result", above: aboveColumnLabels, left: ["copy.source"] },
  ];
}

function _buildInferredLayoutSlot(
  theme: ResolvedVideoTheme,
  topBounds: Readonly<{ x: number; y: number; width: number; height: number }>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["signal"],
      inferredLayoutMessage.message,
      52,
      122,
      856,
      12,
      1,
    ),
    slotId: "signal.inferredLayout",
    availableBounds: topBounds,
  };
}

function _buildPrimaryHeadingSlots(
  input: Input,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const topBounds = { x: 0, y: 0, width: 960, height: SOURCE_PAGE_TOP_OUTER };
  const contextSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["copy", "context"],
      input.copy.context,
      52,
      42,
      856,
      18,
      2,
    ),
    availableBounds: topBounds,
  };
  const evidenceSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_GRID_ITEM,
      ["evidenceLabel"],
      input.evidenceLabel,
      52,
      82,
      856,
      14,
      2,
    ),
    availableBounds: topBounds,
  };
  return input.signal === "whitespace"
    ? [contextSlot, evidenceSlot, _buildInferredLayoutSlot(theme, topBounds)]
    : [contextSlot, evidenceSlot];
}

/**
 * Declares top-band heading and conditional whitespace-qualifier slots with
 * mutual clearance for `getPdfGridTextSlots`.
 */
export function getPdfGridHeadingSlots({
  input,
  theme,
}: Readonly<HeadingSlotsOptions>): readonly TextSlot[] {
  const slots: TextSlot[] = [
    ..._buildPrimaryHeadingSlots(input, theme),
    _getSourceHeadingSlot(input, theme),
    _getResultHeadingSlot(input, theme),
  ];
  return withStockTextClearance(
    slots,
    _buildHeadingRelations(input.signal === "whitespace"),
  );
}
