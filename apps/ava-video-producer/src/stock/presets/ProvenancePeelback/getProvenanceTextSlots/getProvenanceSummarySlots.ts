import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CITATION_TAB_RECT,
  createProvenanceNeighbor,
  FOCAL_LINK_SUMMARY_LOCAL_X,
  getProvenanceCardBounds,
  PROVENANCE_CARD_HALF_STROKE,
  PROVENANCE_CARD_WIDTH,
  PROVENANCE_ITEM,
  PROVENANCE_PRIMARY_HEIGHT,
} from "../ProvenanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProvenancePeelback.schema";

type SummarySlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  cardCorner: number;
  hairlineHalf: number;
};

type Diagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

function _clampRight(
  bounds: StockTextRectangle,
  maxRight: number,
): StockTextRectangle {
  const right = Math.min(bounds.x + bounds.width, maxRight);
  return { ...bounds, width: Math.max(0.01, right - bounds.x) };
}

function _getSummaryDiagnostic(
  theme: ResolvedVideoTheme,
  includeShape: boolean,
): Diagnostic | undefined {
  const cardNeighbor = createProvenanceNeighbor("summary.card", "sketch.box");
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [cardNeighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [
        createProvenanceNeighbor("focalCitation", "sketch.shape"),
      ],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [cardNeighbor],
  });
}

function _buildSummaryCopySlot(options: {
  theme: ResolvedVideoTheme;
  field: "label" | "text";
  text: string;
  y: number;
  fontSize: 18 | 14;
  maxLines: number;
  cardCorner: number;
  hairlineHalf: number;
  diagnostic: Diagnostic | undefined;
}): WrappedTextSlot {
  const { theme, field, text, y, fontSize, maxLines, cardCorner } = options;
  const base = getStockLabelSlot(
    theme,
    PROVENANCE_ITEM,
    ["summary", field],
    text,
    16,
    y,
    368,
    fontSize,
    maxLines,
  );
  const cardBounds = getProvenanceCardBounds({
    slot: base,
    width: PROVENANCE_CARD_WIDTH,
    height: PROVENANCE_PRIMARY_HEIGHT,
    cornerRadius: cardCorner,
    angleDeg: 0,
  });
  const tabTopOuter = CITATION_TAB_RECT.y - PROVENANCE_CARD_HALF_STROKE;
  const clampedRight = _clampRight(
    cardBounds,
    FOCAL_LINK_SUMMARY_LOCAL_X - options.hairlineHalf,
  );
  const height = Math.max(0.01, tabTopOuter - clampedRight.y);
  return {
    ...base,
    availableBounds: { ...clampedRight, height },
    ...(options.diagnostic ?? {}),
  };
}

type CitationTabOptions = {
  theme: ResolvedVideoTheme;
  text: string;
  cardCorner: number;
  hairlineHalf: number;
  diagnostic: Diagnostic | undefined;
};

function _buildCitationTabSlot(options: CitationTabOptions): WrappedTextSlot {
  const { theme, text, cardCorner, hairlineHalf, diagnostic } = options;
  const base = getStockLabelSlot(
    theme,
    PROVENANCE_ITEM,
    ["citationLabel"],
    text,
    32,
    242,
    352,
    12,
    1,
  );
  const cardInset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: PROVENANCE_CARD_WIDTH,
    height: PROVENANCE_PRIMARY_HEIGHT,
    radius: cardCorner,
    stroke: PROVENANCE_CARD_HALF_STROKE,
  });
  const left = Math.max(
    CITATION_TAB_RECT.x + PROVENANCE_CARD_HALF_STROKE,
    PROVENANCE_CARD_HALF_STROKE + cardInset,
  );
  const right = Math.min(
    CITATION_TAB_RECT.x + CITATION_TAB_RECT.width - PROVENANCE_CARD_HALF_STROKE,
    PROVENANCE_CARD_WIDTH - PROVENANCE_CARD_HALF_STROKE - cardInset,
    FOCAL_LINK_SUMMARY_LOCAL_X - hairlineHalf,
  );
  return {
    ...base,
    availableBounds: {
      x: left,
      y: CITATION_TAB_RECT.y + PROVENANCE_CARD_HALF_STROKE,
      width: Math.max(0.01, right - left),
      height: CITATION_TAB_RECT.height - PROVENANCE_CARD_HALF_STROKE * 2,
    },
    ...(diagnostic ?? {}),
  };
}

/**
 * Declares summary heading, body text, and citation tab slots in summary-local
 * coordinates for `getProvenanceTextSlots`.
 */
export function getProvenanceSummarySlots({
  input,
  theme,
  cardCorner,
  hairlineHalf,
}: Readonly<SummarySlotsOptions>): readonly TextSlot[] {
  const copyDiagnostic = _getSummaryDiagnostic(theme, false);
  const tabDiagnostic = _getSummaryDiagnostic(theme, true);
  const labelSlot = _buildSummaryCopySlot({
    theme,
    field: "label",
    text: input.summary.label,
    y: 28,
    fontSize: 18,
    maxLines: 3,
    cardCorner,
    hairlineHalf,
    diagnostic: copyDiagnostic,
  });
  const textSlot = _buildSummaryCopySlot({
    theme,
    field: "text",
    text: input.summary.text,
    y: 96,
    fontSize: 14,
    maxLines: 7,
    cardCorner,
    hairlineHalf,
    diagnostic: copyDiagnostic,
  });
  const tabSlot = _buildCitationTabSlot({
    theme,
    text: input.citationLabel,
    cardCorner,
    hairlineHalf,
    diagnostic: tabDiagnostic,
  });
  const relations: StockTextNeighbors[] = [
    { slotId: "summary.label", below: ["summary.text"] },
    { slotId: "summary.text", above: ["summary.label"] },
  ];
  return [...withStockTextClearance([labelSlot, textSlot], relations), tabSlot];
}
