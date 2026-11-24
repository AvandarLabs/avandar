import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CITATION_UNDERLINE_Y,
  createProvenanceNeighbor,
  FAN_ANGLE_DEG,
  FOCAL_LINK_SOURCE_LOCAL_X,
  getProvenanceCardBounds,
  PROVENANCE_CARD_WIDTH,
  PROVENANCE_ITEM,
  PROVENANCE_OTHER_HEIGHT,
  PROVENANCE_PRIMARY_HEIGHT,
} from "../ProvenanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProvenancePeelback.schema";

type SourceSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  cardCorner: number;
  hairlineHalf: number;
};

type SingleSourceOptions = {
  source: Input["sources"][number];
  index: number;
  isSelected: boolean;
  angleDeg: number;
  showLocators: boolean;
  theme: ResolvedVideoTheme;
  cardCorner: number;
  hairlineHalf: number;
};

type Diagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

function _getSourceDiagnostic(
  theme: ResolvedVideoTheme,
  index: number,
  includeShape: boolean,
): Diagnostic | undefined {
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

function _clampSelectedLeft(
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

function _applySelectedUnderlineBounds(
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
  const lines = measured.value.layout.lines;
  const line0 = lines[0];
  const line1 = lines[1];
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  const line1Top =
    line1 && line1.run.graphemes.length > 0
      ? getTextBoundsFromRun({
          run: line1.run,
          anchor: "start",
          baseline: slot.y + line1.baseline - line0.baseline,
        }).yMin - textStroke
      : undefined;
  const hitsLine0 = CITATION_UNDERLINE_Y - hairlineHalf <= slot.y;
  const hitsLine1 =
    line1Top !== undefined && CITATION_UNDERLINE_Y + hairlineHalf > line1Top;
  if (!hitsLine0 && !hitsLine1) {
    return bounds;
  }
  const clampedBottom = Math.min(
    bounds.y + bounds.height,
    CITATION_UNDERLINE_Y - hairlineHalf,
  );
  return { ...bounds, height: Math.max(0.01, clampedBottom - bounds.y) };
}

function _buildSheetSlot(options: {
  base: WrappedTextSlot;
  height: number;
  cardCorner: number;
  angleDeg: number;
  isSelected: boolean;
  hairlineHalf: number;
  clampAboveUnderline: boolean;
  isSelectedExcerpt: boolean;
  diagnostic: Diagnostic | undefined;
}): WrappedTextSlot {
  const { base, height, cardCorner, angleDeg, isSelected, hairlineHalf } =
    options;
  const cardBounds = _clampSelectedLeft(
    getProvenanceCardBounds({
      slot: base,
      width: PROVENANCE_CARD_WIDTH,
      height,
      cornerRadius: cardCorner,
      angleDeg,
    }),
    isSelected,
    hairlineHalf,
  );
  let bounds = cardBounds;
  if (options.clampAboveUnderline && isSelected) {
    const maxBottom = Math.min(
      bounds.y + bounds.height,
      CITATION_UNDERLINE_Y - hairlineHalf,
    );
    bounds = { ...bounds, height: Math.max(0.01, maxBottom - bounds.y) };
  }
  if (options.isSelectedExcerpt) {
    bounds = _applySelectedUnderlineBounds(base, bounds, hairlineHalf);
  }
  return { ...base, availableBounds: bounds, ...(options.diagnostic ?? {}) };
}

function _buildSourceRelations(
  titleId: string,
  locatorId: string | undefined,
  excerptId: string,
): StockTextNeighbors[] {
  if (!locatorId) {
    return [
      { slotId: titleId, below: [excerptId] },
      { slotId: excerptId, above: [titleId] },
    ];
  }
  return [
    { slotId: titleId, below: [locatorId] },
    { slotId: locatorId, above: [titleId], below: [excerptId] },
    { slotId: excerptId, above: [locatorId] },
  ];
}

function _buildSheetLabel(options: {
  theme: ResolvedVideoTheme;
  index: number;
  field: "title" | "locator" | "excerpt";
  text: string;
  y: number;
  fontSize: 14 | 12;
  maxLines: number;
  height: number;
  cardCorner: number;
  angleDeg: number;
  isSelected: boolean;
  hairlineHalf: number;
  diagnostic: Diagnostic | undefined;
}): WrappedTextSlot {
  return _buildSheetSlot({
    base: getStockLabelSlot(
      options.theme,
      PROVENANCE_ITEM,
      ["sources", options.index, options.field],
      options.text,
      16,
      options.y,
      368,
      options.fontSize,
      options.maxLines,
    ),
    height: options.height,
    cardCorner: options.cardCorner,
    angleDeg: options.angleDeg,
    isSelected: options.isSelected,
    hairlineHalf: options.hairlineHalf,
    clampAboveUnderline: options.field !== "excerpt",
    isSelectedExcerpt: options.isSelected && options.field === "excerpt",
    diagnostic: options.diagnostic,
  });
}

type SharedSheetConfig = {
  theme: ResolvedVideoTheme;
  index: number;
  height: number;
  cardCorner: number;
  angleDeg: number;
  isSelected: boolean;
  hairlineHalf: number;
};

function _buildTitleAndLocator(
  source: Input["sources"][number],
  showLocators: boolean,
  shared: SharedSheetConfig,
  diagnostic: Diagnostic | undefined,
): { titleSlot: WrappedTextSlot; locatorSlot: WrappedTextSlot | undefined } {
  const titleSlot = _buildSheetLabel({
    ...shared,
    field: "title",
    text: source.title,
    y: 26,
    fontSize: 14,
    maxLines: 2,
    diagnostic,
  });
  const locatorSlot = showLocators
    ? _buildSheetLabel({
        ...shared,
        field: "locator",
        text: source.locator,
        y: 64,
        fontSize: 12,
        maxLines: 1,
        diagnostic,
      })
    : undefined;
  return { titleSlot, locatorSlot };
}

function _buildSingleSourceSlots(
  options: SingleSourceOptions,
): readonly TextSlot[] {
  const { source, index, isSelected, angleDeg, showLocators, theme } = options;
  const shared: SharedSheetConfig = {
    theme,
    index,
    height: isSelected ? PROVENANCE_PRIMARY_HEIGHT : PROVENANCE_OTHER_HEIGHT,
    cardCorner: options.cardCorner,
    angleDeg,
    isSelected,
    hairlineHalf: options.hairlineHalf,
  };
  const baseDiagnostic = _getSourceDiagnostic(theme, index, false);
  const { titleSlot, locatorSlot } = _buildTitleAndLocator(
    source,
    showLocators,
    shared,
    baseDiagnostic,
  );
  const excerptSlot = _buildSheetLabel({
    ...shared,
    field: "excerpt",
    text: source.excerpt,
    y: isSelected ? 92 : 82,
    fontSize: 14,
    maxLines: 8,
    diagnostic: _getSourceDiagnostic(theme, index, isSelected),
  });
  const slots = locatorSlot
    ? [titleSlot, locatorSlot, excerptSlot]
    : [titleSlot, excerptSlot];
  return withStockTextClearance(
    slots,
    _buildSourceRelations(
      titleSlot.slotId,
      locatorSlot?.slotId,
      excerptSlot.slotId,
    ),
  );
}

/**
 * Declares title, optional locator, and passage excerpt slots for every source
 * sheet in sheet-local coordinates for `getProvenanceTextSlots`.
 */
export function getProvenanceSourceSlots({
  input,
  theme,
  cardCorner,
  hairlineHalf,
}: Readonly<SourceSlotsOptions>): readonly TextSlot[] {
  const remaining = input.sources.filter((source) => {
    return source.id !== input.selectedSourceId;
  });
  return input.sources.flatMap((source, index) => {
    const isSelected = source.id === input.selectedSourceId;
    const otherIndex = remaining.indexOf(source);
    const angleDeg =
      !isSelected && input.sourceArrangement === "fan"
        ? otherIndex
          ? FAN_ANGLE_DEG
          : -FAN_ANGLE_DEG
        : 0;
    return _buildSingleSourceSlots({
      source,
      index,
      isSelected,
      angleDeg,
      showLocators: input.showLocators,
      theme,
      cardCorner,
      hairlineHalf,
    });
  });
}
