import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  buildCellLiteralPresentation,
  CELL_BEFORE_SPACING,
  CELL_NORMALIZATION_ITEM,
  createCellNeighbor,
  getCellNativeValueRole,
  getCellSlotDiagnostic,
  type CellThemeMetrics,
} from "../CellNormalizationTextGeometry";
import {
  CELL_ROW_BOX_LEFT,
  CELL_ROW_BOX_WIDTH,
  getCellRowClearanceRelations,
  getCellRowSlotBounds,
} from "./getCellRowBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CellNormalization.schema";

type RowEntry = { slot: TextSlot; side: "left" | "right" };

function _createLiteralRowSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  extraTrackingPx: number,
): SingleLineTextSlot {
  const role = getCellNativeValueRole(theme, extraTrackingPx);
  return {
    item: CELL_NORMALIZATION_ITEM,
    slotId,
    fieldPath,
    tokenPath: "text.graphic.value",
    text,
    role,
    fontSize: role.fontSize,
    x,
    y,
    width: Math.max(0.01, CELL_ROW_BOX_LEFT + CELL_ROW_BOX_WIDTH - x),
    policy: "single-line",
    classicValidation: { policy: "unbounded", allowParagraphs: true },
  };
}

function _createRowSublabelSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldKey: "original" | "change",
  text: string,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CELL_NORMALIZATION_ITEM,
      ["columnLabels", fieldKey],
      text,
      88,
      42,
      352,
      12,
      1,
    ),
    slotId,
  };
}

function _buildPrimaryEntries(
  row: Input["rows"][number],
  index: number,
  showWhitespace: boolean,
  theme: ResolvedVideoTheme,
): RowEntry[] {
  const before = buildCellLiteralPresentation(row.before, showWhitespace);
  const after = buildCellLiteralPresentation(row.after, showWhitespace);
  const beforeEntry: RowEntry = {
    slot: _createLiteralRowSlot(
      theme,
      `rows.${index}.before`,
      ["rows", index, "before"],
      before,
      88,
      22,
      CELL_BEFORE_SPACING,
    ),
    side: "left",
  };
  if (row.before === row.after) {
    return [beforeEntry];
  }
  return [
    beforeEntry,
    {
      slot: _createLiteralRowSlot(
        theme,
        `rows.${index}.after`,
        ["rows", index, "after"],
        after,
        88,
        22,
        0,
      ),
      side: "left",
    },
  ];
}

function _buildRetainedEntries(
  row: Input["rows"][number],
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isInline: boolean,
): RowEntry[] {
  const before = buildCellLiteralPresentation(row.before, input.showWhitespace);
  const sublabel: RowEntry[] = isInline
    ? [
        {
          slot: _createRowSublabelSlot(
            theme,
            `rows.${index}.retainedSublabel`,
            "original",
            input.columnLabels.original,
          ),
          side: "left",
        },
      ]
    : [];
  return [
    ...sublabel,
    {
      slot: _createLiteralRowSlot(
        theme,
        `rows.${index}.retained`,
        ["rows", index, "before"],
        before,
        isInline ? 88 : 514,
        isInline ? 62 : 22,
        0,
      ),
      side: isInline ? "left" : "right",
    },
  ];
}

function _buildEditEntries(
  row: Input["rows"][number],
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isInline: boolean,
): RowEntry[] {
  if (!input.showEditLabels) {
    return [];
  }
  const sublabel: RowEntry[] = isInline
    ? []
    : [
        {
          slot: _createRowSublabelSlot(
            theme,
            `rows.${index}.editSublabel`,
            "change",
            input.columnLabels.change,
          ),
          side: "left",
        },
      ];
  return [
    ...sublabel,
    {
      slot: {
        ...getStockLabelSlot(
          theme,
          CELL_NORMALIZATION_ITEM,
          ["rows", index, "editLabel"],
          row.editLabel,
          isInline ? 514 : 88,
          isInline ? 22 : 62,
          352,
          12,
          2,
        ),
        slotId: `rows.${index}.editLabel`,
      },
      side: isInline ? "right" : "left",
    },
  ];
}

function _applyRowBounds(
  entry: RowEntry,
  index: number,
  isInline: boolean,
  isChanged: boolean,
  theme: ResolvedVideoTheme,
  metrics: CellThemeMetrics,
): TextSlot {
  const diagnostic = getCellSlotDiagnostic({
    theme,
    boxNeighbor: createCellNeighbor(`rows.${index}.frame`, "sketch.box"),
    shapeNeighbor:
      !isInline || isChanged
        ? createCellNeighbor(
            isChanged ? `rows.${index}.bracket` : "originalRail",
            "sketch.shape",
          )
        : undefined,
    motionNeighbor:
      isChanged && entry.slot.slotId === `rows.${index}.before`
        ? createCellNeighbor(`rows.${index}.edit`, "motion.travel.easing")
        : undefined,
  });
  return {
    ...entry.slot,
    availableBounds: getCellRowSlotBounds(
      entry.slot,
      entry.side,
      isInline,
      isChanged,
      metrics,
    ),
    ...diagnostic,
  };
}

/**
 * Declares all per-row literal and label slots in row-local coordinates for
 * `getCellNormalizationTextSlots`.
 */
export function getCellRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: CellThemeMetrics,
): TextSlot[] {
  const isInline = input.comparison === "inline-ghost";
  return input.rows.flatMap((row, index) => {
    const isChanged = row.before !== row.after;
    const entries: RowEntry[] = [
      ..._buildPrimaryEntries(row, index, input.showWhitespace, theme),
      ..._buildRetainedEntries(row, index, input, theme, isInline),
      ..._buildEditEntries(row, index, input, theme, isInline),
    ];
    const bounded = entries.map((entry) => {
      return _applyRowBounds(entry, index, isInline, isChanged, theme, metrics);
    });
    const relations = getCellRowClearanceRelations(
      index,
      bounded,
      isInline,
      isChanged,
      input.showEditLabels,
    );
    return [...withStockTextClearance(bounded, relations)];
  });
}
