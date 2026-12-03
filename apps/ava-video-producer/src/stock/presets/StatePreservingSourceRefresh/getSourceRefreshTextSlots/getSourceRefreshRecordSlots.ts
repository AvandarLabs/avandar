import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createRefreshNeighbor,
  DIVIDER_X,
  getRefreshSlotDiagnostic,
  getRefreshStrokeHalf,
  ROW_CORNER,
  ROW_HEIGHT,
  ROW_WIDTH,
  ROW_X,
  ROW_Y_BASE,
  ROW_Y_STEP,
  SOURCE_REFRESH_ITEM,
  SOURCE_SLIDE_DELTA_Y,
  type SourceRefreshDiagnostic,
} from "../SourceRefreshTextGeometry";
import { getSourceRefreshHumanSlots } from "./getSourceRefreshHumanSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StatePreservingSourceRefresh.schema";

type RecordSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type RowContext = {
  input: Input;
  record: Input["records"][number];
  source: Input["sourceRows"][number] | undefined;
  sourceIndex: number;
  index: number;
  rowY: number;
  theme: ResolvedVideoTheme;
};

function _getRowInset(
  slot: TextSlot,
  rowY: number,
  theme: ResolvedVideoTheme,
): number {
  return getRoundedRectInsetFromTextSlot({
    slot,
    width: ROW_WIDTH,
    height: ROW_HEIGHT,
    radius: ROW_CORNER * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: rowY,
  });
}

function _getDerivedSideBounds(
  slot: TextSlot,
  rowY: number,
  theme: ResolvedVideoTheme,
  bottomMargin = 0,
  extraInset = 0,
): StockTextRectangle {
  const outerInset = Math.max(_getRowInset(slot, rowY, theme), extraInset);
  const left = ROW_X + BOX_HALF_STROKE + outerInset;
  const right = Math.min(
    ROW_X + ROW_WIDTH - BOX_HALF_STROKE - outerInset,
    DIVIDER_X - getRefreshStrokeHalf(theme),
  );
  const top = rowY + BOX_HALF_STROKE;
  const bottom = rowY + ROW_HEIGHT - BOX_HALF_STROKE - bottomMargin;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRowIdSlot(
  record: Input["records"][number],
  index: number,
  rowY: number,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: SOURCE_REFRESH_ITEM,
    slotId: `records.${index}.id`,
    fieldPath: ["records", index, "id"],
    text: record.id,
    x: 65,
    y: rowY + 28,
    width: DIVIDER_X - 65,
  });
  return {
    ...base,
    availableBounds: _getDerivedSideBounds(base, rowY, theme),
    ...getRefreshSlotDiagnostic({
      theme,
      boxNeighbor: createRefreshNeighbor(`records.${index}.row`, "sketch.box"),
      shapeNeighbor: createRefreshNeighbor(
        `records.${index}.divider`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildRowLabelSlot(
  record: Input["records"][number],
  index: number,
  rowY: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    SOURCE_REFRESH_ITEM,
    ["records", index, "label"],
    record.label,
    220,
    rowY + 22,
    350,
    12,
    1,
  );
  return {
    ...base,
    availableBounds: _getDerivedSideBounds(base, rowY, theme),
    ...getRefreshSlotDiagnostic({
      theme,
      boxNeighbor: createRefreshNeighbor(`records.${index}.row`, "sketch.box"),
      shapeNeighbor: createRefreshNeighbor(
        `records.${index}.divider`,
        "sketch.shape",
      ),
      includeTravel: true,
    }),
  };
}

function _buildDerivedSlots({
  input,
  record,
  source,
  sourceIndex,
  index,
  rowY,
  theme,
}: Readonly<RowContext>): TextSlot[] {
  const isChanged = source !== undefined && source.label !== record.label;
  const sourceSlots: WrappedTextSlot[] = isChanged
    ? [_buildSourceSlideSlot(source, sourceIndex, index, rowY, theme)]
    : [];
  return [
    _buildRowIdSlot(record, index, rowY, theme),
    _buildRowLabelSlot(record, index, rowY, theme),
    ...sourceSlots,
    _buildOutcomeSlot(input, source, isChanged, index, rowY, theme),
  ];
}

function _getRowDiagnostic(
  theme: ResolvedVideoTheme,
  index: number,
  includeReveal: boolean,
): SourceRefreshDiagnostic | undefined {
  return getRefreshSlotDiagnostic({
    theme,
    boxNeighbor: createRefreshNeighbor(`records.${index}.row`, "sketch.box"),
    shapeNeighbor: createRefreshNeighbor(
      `records.${index}.divider`,
      "sketch.shape",
    ),
    includeTravel: true,
    includeReveal,
  });
}

function _buildSourceSlideSlot(
  source: Input["sourceRows"][number],
  sourceIndex: number,
  index: number,
  rowY: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SOURCE_REFRESH_ITEM,
      ["sourceRows", sourceIndex, "label"],
      source.label,
      220,
      rowY + 22,
      350,
      12,
      1,
    ),
    slotId: `records.${index}.sourceLabel`,
  };
  const startInset = _getRowInset(
    { ...base, y: rowY + 22 + SOURCE_SLIDE_DELTA_Y },
    rowY,
    theme,
  );
  return {
    ...base,
    availableBounds: _getDerivedSideBounds(
      base,
      rowY,
      theme,
      SOURCE_SLIDE_DELTA_Y,
      startInset,
    ),
    ..._getRowDiagnostic(theme, index, true),
  };
}

function _buildOutcomeSlot(
  input: Readonly<Input>,
  source: Input["sourceRows"][number] | undefined,
  isChanged: boolean,
  index: number,
  rowY: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const text = !source
    ? input.labels.missing
    : !isChanged
      ? input.labels.unchanged
      : "";
  const fieldPath = !source
    ? (["labels", "missing"] as const)
    : !isChanged
      ? (["labels", "unchanged"] as const)
      : ([] as const);
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SOURCE_REFRESH_ITEM,
      fieldPath,
      text,
      220,
      rowY + 56,
      350,
      12,
      3,
    ),
    slotId: `records.${index}.outcome`,
  };
  return {
    ...base,
    availableBounds: _getDerivedSideBounds(base, rowY, theme),
    ..._getRowDiagnostic(theme, index, false),
  };
}

/** Declares every record row's derived and human-pinned text slots. */
export function getSourceRefreshRecordSlots({
  input,
  theme,
}: Readonly<RecordSlotsOptions>): TextSlot[] {
  return input.records.flatMap((record, index) => {
    const sourceIndex = input.sourceRows.findIndex(({ id }) => {
      return id === record.id;
    });
    const source = sourceIndex >= 0 ? input.sourceRows[sourceIndex] : undefined;
    const rowY = ROW_Y_BASE + index * ROW_Y_STEP;
    return [
      ..._buildDerivedSlots({
        input,
        record,
        source,
        sourceIndex,
        index,
        rowY,
        theme,
      }),
      ...getSourceRefreshHumanSlots(record, index, rowY, theme),
    ];
  });
}
