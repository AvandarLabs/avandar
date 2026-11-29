import { prop } from "@avandar/utils";
import {
  getGeospatialCircleRegion,
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
} from "../../geospatial/geospatialTextSlots";
import { getChartMotionProgressBounds } from "../../legacy/getChartCounterRange";
import {
  getCoordinateTriageGeometryFromInput,
  getCoordinateTriageSourcePositionFromIndex,
} from "../getCoordinateTriageGeometryFromInput";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CoordinateQualityTriage.schema";

const ITEM = "coordinate-quality-triage";

function _rowRaw(
  theme: ResolvedVideoTheme,
  index: number,
  suffix: string,
  text: string,
  x: number,
  y: number,
  width: number,
): SingleLineTextSlot {
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `rows.${index}.${suffix}`,
    fieldPath: ["rows", index],
    text,
    x,
    y,
    width,
    nativeAttributes: true,
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  });
}

function _rowLabel(
  input: Input,
  theme: ResolvedVideoTheme,
  halfStroke: number,
  row: Input["rows"][number],
  index: number,
  y: number,
): TextSlot {
  return {
    ...getGeospatialLabelSlot(
      theme,
      ITEM,
      ["rows", index, "id"],
      row.id,
      510,
      y + 4,
      410,
      12,
      1,
    ),
    availableBounds: {
      x: 475,
      y: y - 10 + halfStroke,
      width: 445,
      height: (input.showValues ? 22 : 69) - halfStroke * 2,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}

function _values(
  input: Input,
  theme: ResolvedVideoTheme,
  halfStroke: number,
  row: Input["rows"][number],
  index: number,
  y: number,
): TextSlot[] {
  return (["latitude", "longitude"] as const).map((field, fieldIndex) => {
    return {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["rows", index, field],
        JSON.stringify(row[field]),
        480 + fieldIndex * 230,
        y + 22,
        210,
        12,
        3,
      ),
      availableBounds: {
        x: 480 + fieldIndex * 230,
        y: y - 10 + halfStroke,
        width: 210,
        height:
          index < input.rows.length - 1
            ? 69 - halfStroke * 2
            : 600 - (y - 10 + halfStroke),
      },
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? ("rough-shape" as const)
        : undefined,
    };
  });
}

function _tokenRegion(
  input: Input,
  theme: ResolvedVideoTheme,
  row: Input["rows"][number],
  index: number,
): StockTextRectangle {
  const source = getCoordinateTriageSourcePositionFromIndex(index);
  const geometry = getCoordinateTriageGeometryFromInput({ input, row, index });
  const progress = getChartMotionProgressBounds(theme, "travel");
  const positions = [progress.minimum, progress.maximum].map((value) => {
    return {
      x: source.x + (geometry.targetX - source.x) * value,
      y: source.y + (geometry.targetY - source.y) * value,
    };
  });
  const circle = getGeospatialCircleRegion(theme, 0, 0, 9);
  const xs = positions.map(prop("x"));
  const ys = positions.map(prop("y"));
  const x = Math.max(circle.x, -Math.min(...xs));
  const y = Math.max(circle.y, -Math.min(...ys));
  return {
    x,
    y,
    width: Math.min(circle.x + circle.width, 960 - Math.max(...xs)) - x,
    height: Math.min(circle.y + circle.height, 600 - Math.max(...ys)) - y,
  };
}

function _row(
  input: Input,
  theme: ResolvedVideoTheme,
  halfStroke: number,
  row: Input["rows"][number],
  index: number,
): TextSlot[] {
  const y = getCoordinateTriageSourcePositionFromIndex(index).y;
  const geometry = getCoordinateTriageGeometryFromInput({ input, row, index });
  const key = _rowRaw(theme, index, "key", String(index + 1), 450, y + 4, 18);
  return [
    {
      ...key,
      anchor: "middle",
      availableBounds: getGeospatialCircleRegion(theme, 450, y, 9),
    },
    _rowLabel(input, theme, halfStroke, row, index, y),
    ...(geometry.reason === "plotted"
      ? [
          _rowRaw(
            theme,
            index,
            "reference",
            `→${geometry.representativeIndex + 1}`,
            472,
            y + 4,
            38,
          ),
        ]
      : []),
    ...(input.showValues
      ? _values(input, theme, halfStroke, row, index, y)
      : []),
    {
      ..._rowRaw(theme, index, "token", String(index + 1), 0, 4, 18),
      role: theme.semantic.text.graphic.data,
      anchor: "middle",
      availableBounds: _tokenRegion(input, theme, row, index),
    },
  ];
}

/**
 * Builds the source-row key, label, plotted reference, coordinate values, and
 * moving token text slots for every coordinate triage input row.
 *
 * Called by `getCoordinateQualityTriageTextSlots` before applying geospatial
 * neighbor clearance.
 */
export function getTriageRowTextSlots({
  input,
  theme,
  halfStroke,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
  halfStroke: number;
}>): TextSlot[] {
  return input.rows.flatMap((row, index) => {
    return _row(input, theme, halfStroke, row, index);
  });
}
