import { getFontSizeFromStep } from "../../theme/getFontSizeFromStep";
import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  getGeospatialTextPaint,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import { getGridGeometry } from "./getGridGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./SpatialGridBinning.schema";

const ITEM = "spatial-grid-binning";
/** All fixed text and co-moving circle-local token geometry, without frames. */
export function getGridTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const geometry = getGridGeometry(input);
  return withGeospatialTextClearance(
    [
      ..._headings(input, theme),
      ...geometry.cells.flatMap((cell) => {
        return _cellSlots(theme, cell);
      }),
      ...input.points.flatMap((point, index) => {
        return _pointSlots(theme, point, index);
      }),
    ],
    _relations(input),
  );
}
function _headings(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const stroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const rough = theme.semantic.sketch.box.roughness
    ? ("rough-shape" as const)
    : undefined;
  return [
    label(["copy", "context"], input.copy.context, 40, 34, 880, 16, 2),
    label(["copy", "before"], input.copy.before, 40, 78, 400, 12, 3),
    label(["copy", "after"], input.copy.after, 450, 78, 400, 12, 3),
    {
      ...label(["labels", "unit"], input.labels.unit, 40, 130, 400, 12, 2),
      availableBounds: {
        x: 40,
        y: 0,
        width: 400,
        height: _getSourceTop(input, stroke),
      },
      unsupportedGeometry: rough,
    },
    {
      ...label(["labels", "total"], input.labels.total, 450, 485, 400, 12, 3),
      availableBounds: {
        x: 450,
        y: 464 + stroke,
        width: 400,
        height: 136 - stroke,
      },
      unsupportedGeometry: rough,
    },
    {
      ...label(["labels", "zero"], input.labels.zero, 496, 130, 420, 12, 2),
      availableBounds: {
        x: 482 + stroke,
        y: 0,
        width: 478 - stroke,
        height: 164 - stroke,
      },
      unsupportedGeometry: rough,
    },
    ..._rawHeadingSlots(input, theme),
  ];
}
function _rawHeadingSlots(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  return [_zeroSlot(theme), _totalSlot(input, theme)];
}
function _zeroSlot(theme: ResolvedVideoTheme): SingleLineTextSlot {
  const stroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: "legend.zero",
    fieldPath: ["labels", "zero"],
    text: "0",
    x: 466,
    y: 141,
    width: 32,
    anchor: "middle",
    roleName: "body",
    nativeAttributes: true,
    availableBounds: {
      x: 450 + stroke,
      y: 118 + stroke,
      width: 32 - 2 * stroke,
      height: 34 - 2 * stroke,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  });
  return {
    ...slot,
    fontSize: getFontSizeFromStep({
      fontSizes: theme.mantine.fontSizes,
      step: "md",
    }),
  };
}
function _totalSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const stroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: "points.total",
    fieldPath: ["points"],
    text: String(input.points.length),
    x: 870,
    y: 485,
    width: 420,
    anchor: "end",
    roleName: "body",
    availableBounds: {
      x: 450,
      y: 464 + stroke,
      width: 510,
      height: 136 - stroke,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  });
}
function _cellSlots(
  theme: ResolvedVideoTheme,
  cell: ReturnType<typeof getGridGeometry>["cells"][number],
): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const stroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const availableBounds = {
    x: cell.x + stroke,
    y: cell.y + stroke,
    width: cell.width - 2 * stroke,
    height: cell.count ? 52 - 8.5 - 2 * stroke : cell.height - 2 * stroke,
  };
  const geometry = {
    availableBounds,
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      (cell.count > 0 && theme.semantic.sketch.shape.roughness)
        ? ("rough-shape" as const)
        : undefined,
  };
  return [
    _cellCoordinates(theme, cell, geometry),
    {
      ...label(
        ["cells", cell.index, "count"],
        String(cell.count),
        cell.x + cell.width - 56,
        cell.y + 26,
        50,
        20,
        1,
      ),
      fieldPath: ["points"],
      envelopeTexts: Array.from({ length: cell.count + 1 }, (_, count) => {
        return String(count);
      }),
      ...geometry,
    },
  ];
}
function _cellCoordinates(
  theme: ResolvedVideoTheme,
  cell: ReturnType<typeof getGridGeometry>["cells"][number],
  geometry: Pick<TextSlot, "availableBounds" | "unsupportedGeometry">,
): TextSlot {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return {
    ...label(
      ["cells", cell.index, "coordinates"],
      `${cell.column + 1} · ${cell.row + 1}`,
      cell.x + 10,
      cell.y + 24,
      60,
      12,
      1,
    ),
    fieldPath: ["grid"],
    ...geometry,
  };
}
function _pointSlots(
  theme: ResolvedVideoTheme,
  point: Input["points"][number],
  index: number,
): TextSlot[] {
  const x = 40 + (index % 4) * 220,
    y = 534 + Math.floor(index / 4) * 28;
  return [
    getGeospatialRawSlot(theme, {
      item: ITEM,
      slotId: `points.${index}.number`,
      fieldPath: ["points", index],
      text: `${index + 1}·`,
      x,
      y,
      width: 220,
      availableBounds: { x, y: 0, width: 220, height: 600 },
    }),
    {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["points", index, "id"],
        point.id,
        x + 28,
        y,
        180,
        12,
        1,
      ),
      availableBounds: { x: x + 28, y: 0, width: 180, height: 600 },
    },
    _tokenSlot(theme, index),
  ];
}
function _tokenSlot(
  theme: ResolvedVideoTheme,
  index: number,
): SingleLineTextSlot {
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `points.${index}.token`,
    fieldPath: ["points", index],
    text: String(index + 1),
    x: 0,
    y: 4,
    width: 17,
    anchor: "middle",
  });
  const radius =
    8.5 - (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const paint = getGeospatialTextPaint(slot);
  const extent = paint
    ? Math.max(Math.abs(paint.xMin), Math.abs(paint.xMax))
    : radius;
  const vertical = Math.sqrt(Math.max(0, radius * radius - extent * extent));
  return {
    ...slot,
    availableBounds: {
      x: -radius,
      y: -vertical,
      width: 2 * radius,
      height: 2 * vertical,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}
/** Applies the same frame pose to text and its containing circle bounds. */
export function getGridTokenSlotAtPoint(
  slot: SingleLineTextSlot,
  point: Readonly<{ x: number; y: number }>,
): SingleLineTextSlot {
  const bounds = slot.availableBounds;
  return {
    ...slot,
    x: slot.x + point.x,
    y: slot.y + point.y,
    availableBounds: bounds
      ? { ...bounds, x: bounds.x + point.x, y: bounds.y + point.y }
      : undefined,
  };
}
function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    {
      slotId: "copy.before",
      above: ["copy.context"],
      below: ["labels.unit"],
      right: ["copy.after"],
    },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      below: ["legend.zero", "labels.zero"],
      left: ["copy.before"],
    },
    { slotId: "labels.unit", above: ["copy.before"] },
    { slotId: "labels.zero", above: ["copy.after"], left: ["legend.zero"] },
    { slotId: "legend.zero", above: ["copy.after"], right: ["labels.zero"] },
    {
      slotId: "labels.total",
      right: ["points.total"],
      below: input.points.slice(0, 4).flatMap((_, index) => {
        return [`points.${index}.id`, `points.${index}.number`];
      }),
    },
    { slotId: "points.total", left: ["labels.total"] },
    ..._cellRelations(input),
    ...input.points.flatMap((_, index) => {
      return _pointRelations(input, index);
    }),
  ];
}

function _cellRelations(input: Input): GeospatialTextNeighbors[] {
  return getGridGeometry(input).cells.flatMap((cell) => {
    return [
      {
        slotId: `cells.${cell.index}.coordinates`,
        right: [`cells.${cell.index}.count`],
      },
      {
        slotId: `cells.${cell.index}.count`,
        left: [`cells.${cell.index}.coordinates`],
      },
    ];
  });
}

function _getSourceTop(input: Input, stroke: number): number {
  return Math.min(
    164 - stroke,
    ...(input.showPointGhosts
      ? getGridGeometry(input).points.map((point) => {
          return point.sourceY - 4;
        })
      : []),
  );
}
function _identityFields(index: number): string[] {
  return [`points.${index}.number`, `points.${index}.id`];
}
function _pointRelations(
  input: Input,
  index: number,
): GeospatialTextNeighbors[] {
  const above = index > 3 ? _identityFields(index - 4) : [];
  const below =
    index + 4 < input.points.length ? _identityFields(index + 4) : [];
  const neighbor =
    index % 4 < 3 && index + 1 < input.points.length
      ? [`points.${index + 1}.number`]
      : [];
  return [
    {
      slotId: `points.${index}.number`,
      above,
      below,
      right: [`points.${index}.id`, ...neighbor],
    },
    {
      slotId: `points.${index}.id`,
      above,
      below,
      left: [`points.${index}.number`],
      right: neighbor,
    },
  ];
}
