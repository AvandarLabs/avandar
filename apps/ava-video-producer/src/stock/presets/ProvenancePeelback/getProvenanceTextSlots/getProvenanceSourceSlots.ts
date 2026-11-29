import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CITATION_UNDERLINE_Y,
  FAN_ANGLE_DEG,
  getProvenanceCardBounds,
  PROVENANCE_CARD_WIDTH,
  PROVENANCE_ITEM,
  PROVENANCE_OTHER_HEIGHT,
  PROVENANCE_PRIMARY_HEIGHT,
} from "../ProvenanceTextGeometry";
import {
  applySelectedUnderlineBounds,
  clampSelectedSourceLeft,
  getProvenanceSourceDiagnostic,
  type ProvenanceSourceDiagnostic,
} from "./getProvenanceSourceHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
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

type SharedSheetConfig = {
  theme: ResolvedVideoTheme;
  index: number;
  height: number;
  cardCorner: number;
  angleDeg: number;
  isSelected: boolean;
  hairlineHalf: number;
};

type SheetLabelOptions = SharedSheetConfig & {
  field: "title" | "locator" | "excerpt";
  text: string;
  y: number;
  fontSize: 14 | 12;
  maxLines: number;
  diagnostic: ProvenanceSourceDiagnostic | undefined;
};

function _buildSheetSlot(options: {
  base: WrappedTextSlot;
  height: number;
  cardCorner: number;
  angleDeg: number;
  isSelected: boolean;
  hairlineHalf: number;
  clampAboveUnderline: boolean;
  isSelectedExcerpt: boolean;
  diagnostic: ProvenanceSourceDiagnostic | undefined;
}): WrappedTextSlot {
  const { base, height, cardCorner, angleDeg, isSelected, hairlineHalf } =
    options;
  const baseBounds = clampSelectedSourceLeft(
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
  const underlineClamped =
    options.clampAboveUnderline && isSelected
      ? {
          ...baseBounds,
          height: Math.max(
            0.01,
            Math.min(
              baseBounds.y + baseBounds.height,
              CITATION_UNDERLINE_Y - hairlineHalf,
            ) - baseBounds.y,
          ),
        }
      : baseBounds;
  const bounds = options.isSelectedExcerpt
    ? applySelectedUnderlineBounds(base, underlineClamped, hairlineHalf)
    : underlineClamped;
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
    { slotId: titleId, below: [locatorId, excerptId] },
    { slotId: locatorId, above: [titleId], below: [excerptId] },
    { slotId: excerptId, above: [titleId, locatorId] },
  ];
}

function _buildSheetLabel(options: SheetLabelOptions): WrappedTextSlot {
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

function _buildTitleAndLocator(
  source: Input["sources"][number],
  showLocators: boolean,
  shared: SharedSheetConfig,
  diagnostic: ProvenanceSourceDiagnostic | undefined,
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
  const baseDiagnostic = getProvenanceSourceDiagnostic(theme, index, false);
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
    diagnostic: getProvenanceSourceDiagnostic(theme, index, isSelected),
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
