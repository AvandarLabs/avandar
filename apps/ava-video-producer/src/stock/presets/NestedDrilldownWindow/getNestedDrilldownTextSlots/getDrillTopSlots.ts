import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CHEVRON_BOTTOM_Y,
  CHEVRON_LEFT_CAP,
  CHEVRON_RIGHT_MITER,
  CHEVRON_TOP_Y,
  COMPARTMENT_WIDTH,
  createDrillNeighbor,
  getDrillParentGroups,
  getDrillSelectionHalfStroke,
  getDrillSlotDiagnostic,
  NESTED_DRILLDOWN_ITEM,
  PARENT_Y,
} from "../NestedDrilldownTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../NestedDrilldownWindow.schema";

function _overlapsRangeX(
  lines: ReturnType<typeof getStockSlotLineBounds>,
  xMin: number,
  xMax: number,
): boolean {
  return lines.some((line) => {
    return line.xMax > xMin && line.xMin < xMax;
  });
}

function _overlapsAnyChevron(
  input: Readonly<Input>,
  lines: ReturnType<typeof getStockSlotLineBounds>,
): boolean {
  return input.selectionPath.some((_value, index) => {
    const chevronX = 392 + index * 266;
    return _overlapsRangeX(
      lines,
      chevronX - CHEVRON_LEFT_CAP,
      chevronX + 6 + CHEVRON_RIGHT_MITER,
    );
  });
}

function _buildTitleSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    NESTED_DRILLDOWN_ITEM,
    ["labels", "title"],
    input.labels.title,
    44,
    50,
    872,
    24,
    2,
  );
  const hitsChevron = _overlapsAnyChevron(input, getStockSlotLineBounds(base));
  const bottom = hitsChevron ? CHEVRON_TOP_Y : PARENT_Y - BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom),
    },
    ...getDrillSlotDiagnostic({
      theme,
      shapeNeighbor: hitsChevron
        ? createDrillNeighbor("breadcrumb.chevron", "sketch.shape")
        : undefined,
    }),
  };
}

function _getSelectedParentBottom(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  boxes: ReadonlyArray<Readonly<{ xMin: number; xMax: number }>>,
): number {
  const parentGroups = getDrillParentGroups(input);
  const parentX = 44 + parentGroups.indexOf(input.selectionPath[0]) * 292;
  const selectionHalf = getDrillSelectionHalfStroke(input, theme);
  const hitsSelected = boxes.some((box) => {
    return (
      box.xMax > parentX - selectionHalf &&
      box.xMin < parentX + COMPARTMENT_WIDTH + selectionHalf
    );
  });
  return hitsSelected ? PARENT_Y - selectionHalf : PARENT_Y - BOX_HALF_STROKE;
}

function _buildBreadcrumbLevelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  value: string,
  index: number,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: NESTED_DRILLDOWN_ITEM,
    slotId: `selectionPath.${index}`,
    fieldPath: ["selectionPath", index],
    text: value,
    x: 408 + index * 266,
    y: 116,
    width:
      index + 1 < input.selectionPath.length
        ? 250
        : STOCK_TEXT_CANVAS.width - (408 + index * 266),
  });
  const left = 392 + index * 266 + 6 + CHEVRON_RIGHT_MITER;
  const right =
    index + 1 < input.selectionPath.length
      ? 392 + (index + 1) * 266 - CHEVRON_LEFT_CAP
      : STOCK_TEXT_CANVAS.width;
  const paint = getStockTextPaint(base);
  const bottom = _getSelectedParentBottom(input, theme, paint ? [paint] : []);
  return {
    ...base,
    availableBounds: {
      x: left,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, right - left),
      height: Math.max(0.01, bottom),
    },
    ...getDrillSlotDiagnostic({
      theme,
      shapeNeighbor: createDrillNeighbor("breadcrumb.chevron", "sketch.shape"),
    }),
  };
}

function _buildBreadcrumbSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const rootBase = getStockLabelSlot(
    theme,
    NESTED_DRILLDOWN_ITEM,
    ["labels", "root"],
    input.labels.root,
    44,
    108,
    330,
    14,
    2,
  );
  const bottom = _getSelectedParentBottom(
    input,
    theme,
    getStockSlotLineBounds(rootBase),
  );
  const rootSlot: WrappedTextSlot = {
    ...rootBase,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, 392 - CHEVRON_LEFT_CAP),
      height: Math.max(0.01, bottom),
    },
    ...getDrillSlotDiagnostic({
      theme,
      shapeNeighbor: createDrillNeighbor("breadcrumb.chevron", "sketch.shape"),
    }),
  };
  return [
    rootSlot,
    ...input.selectionPath.map((value, index) => {
      return _buildBreadcrumbLevelSlot(input, theme, value, index);
    }),
  ];
}

function _getContextHeadingBounds(
  input: Readonly<Input>,
  base: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): { bounds: StockTextRectangle; hitsChevron: boolean } {
  const lines = [
    ...getStockSlotLineBounds(base),
    ...getStockSlotLineBounds({ ...base, text: input.dimensions[0] }),
  ];
  const bottom = _getSelectedParentBottom(input, theme, lines);
  const hitsChevron = _overlapsAnyChevron(input, lines);
  const top = hitsChevron ? CHEVRON_BOTTOM_Y : STOCK_TEXT_CANVAS.y;
  return {
    bounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - top),
    },
    hitsChevron,
  };
}

function _buildContextHeadingSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      NESTED_DRILLDOWN_ITEM,
      ["labels", "context"],
      input.labels.context,
      44,
      154,
      872,
      14,
      1,
    ),
    slotId: "contextHeading",
    envelopeTexts: [input.dimensions[0], input.labels.context],
  };
  const { bounds, hitsChevron } = _getContextHeadingBounds(input, base, theme);
  return {
    ...base,
    availableBounds: bounds,
    ...getDrillSlotDiagnostic({
      theme,
      boxNeighbor: createDrillNeighbor(
        "parentGroups.0.compartment",
        "sketch.box",
      ),
      shapeNeighbor: hitsChevron
        ? createDrillNeighbor("breadcrumb.chevron", "sketch.shape")
        : undefined,
      includeReveal: true,
    }),
  };
}

/**
 * Declares title, breadcrumb, and context-heading slots for
 * `getNestedDrilldownTextSlots`.
 */
export function getDrillTopSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return [
    _buildTitleSlot(input, theme),
    ..._buildBreadcrumbSlots(input, theme),
    _buildContextHeadingSlot(input, theme),
  ];
}
