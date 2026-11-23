import {
  GEOSPATIAL_CANVAS,
  getGeospatialCircleRegion,
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import {
  getCoordinateTriageGeometryFromInput,
  getCoordinateTriageSourcePositionFromIndex,
} from "./getCoordinateTriageGeometryFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./CoordinateQualityTriage.schema";

const ITEM = "coordinate-quality-triage";
/** Complete intrinsic text for triage preflight and checked drawing. */
export function getCoordinateQualityTriageTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const raw = (options: Parameters<typeof getGeospatialRawSlot>[1]) => {
    return getGeospatialRawSlot(theme, { ...options, item: ITEM });
  };
  const slots: TextSlot[] = [
    label(["copy", "context"], input.copy.context, 40, 34, 880, 16, 2),
    label(["copy", "before"], input.copy.before, 480, 78, 440, 14, 3),
    label(["copy", "after"], input.copy.after, 40, 78, 390, 14, 3),
    {
      ...label(
        ["labels", "plotted"],
        input.labels.plotted,
        40,
        132,
        290,
        14,
        3,
      ),
      availableBounds: { x: 0, y: 0, width: 390, height: 180 - _stroke(theme) },
    },
    label(["labels", "total"], input.labels.total, 480, 553, 350, 12, 3),
    raw({
      item: ITEM,
      slotId: "total",
      fieldPath: ["rows"],
      text: String(input.rows.length),
      x: 880,
      y: 553,
      width: 80,
      roleName: "body",
      inheritedFamily: true,
    }),
    ..._ticks(theme),
    ..._outcomes(input, theme),
    ...input.rows.flatMap((row, index) => {
      return _row(input, theme, row, index);
    }),
  ];
  return withGeospatialTextClearance(slots, _relations(input));
}
function _stroke(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
}
function _ticks(theme: ResolvedVideoTheme): TextSlot[] {
  return (
    [
      ["west", "−180", 50, 410, "start"],
      ["east", "180", 390, 410, "end"],
      ["north", "90", 30, 184, "start"],
      ["south", "−90", 22, 390, "start"],
    ] as const
  ).map(([name, text, x, y, anchor]) => {
    return {
      ...getGeospatialRawSlot(theme, {
        item: ITEM,
        slotId: `ticks.${name}`,
        fieldPath: ["rows"],
        text,
        x,
        y,
        width: name === "north" || name === "south" ? 50 - x : 340,
        anchor,
      }),
      availableBounds:
        name === "north" || name === "south"
          ? { x: 0, y: 0, width: 50 - _stroke(theme), height: 600 }
          : {
              x: 0,
              y: 390 + _stroke(theme),
              width: 960,
              height: 425 - 390 - _stroke(theme) * 2,
            },
      unsupportedGeometry:
        theme.semantic.sketch.shape.roughness ||
        theme.semantic.sketch.box.roughness
          ? "rough-shape"
          : undefined,
    };
  });
}
function _outcomes(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  return (["plotted", "missing", "nonNumeric", "range"] as const).flatMap(
    (reason, index) => {
      const maximum = input.rows.filter((row, rowIndex) => {
        return (
          getCoordinateTriageGeometryFromInput({ input, row, index: rowIndex })
            .reason === reason
        );
      }).length;
      return [
        _outcomeCount(theme, reason, index, maximum),
        ...(index ? [_outcomeLabel(input, theme, reason, index)] : []),
      ];
    },
  );
}
function _outcomeCount(
  theme: ResolvedVideoTheme,
  reason: keyof Input["labels"],
  index: number,
  maximum: number,
): TextSlot {
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `outcomes.${reason}.count`,
    fieldPath: ["labels", reason],
    text: String(maximum),
    envelopeTexts: Array.from({ length: maximum + 1 }, (_, value) => {
      return String(value);
    }),
    x: index ? 145 + (index - 1) * 135 : 370,
    y: index ? 422 : 132,
    width: index ? 120 : 40,
    anchor: "end",
    roleName: "body",
    inheritedFamily: true,
    availableBounds: {
      x: index ? 40 + (index - 1) * 135 : 330,
      y: index ? 390 + _stroke(theme) : 0,
      width: index ? 120 : 60,
      height: index ? 35 - _stroke(theme) * 2 : 180 - _stroke(theme),
    },
    unsupportedGeometry:
      theme.semantic.sketch.shape.roughness ||
      theme.semantic.sketch.box.roughness
        ? "rough-shape"
        : undefined,
  });
}
function _outcomeLabel(
  input: Input,
  theme: ResolvedVideoTheme,
  reason: keyof Input["labels"],
  index: number,
): TextSlot {
  return {
    ...getGeospatialLabelSlot(
      theme,
      ITEM,
      ["labels", reason],
      input.labels[reason],
      40 + (index - 1) * 135,
      516,
      120,
      12,
      6,
    ),
    availableBounds: {
      x: 40 + (index - 1) * 135,
      y: 493 + _stroke(theme),
      width: 120,
      height: 600 - 493 - _stroke(theme),
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-shape"
      : undefined,
  };
}
function _row(
  input: Input,
  theme: ResolvedVideoTheme,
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
    _rowLabel(input, theme, row, index, y),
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
    ...(input.showValues ? _values(input, theme, row, index, y) : []),
    {
      ..._rowRaw(theme, index, "token", String(index + 1), 0, 4, 18),
      role: theme.semantic.text.graphic.data,
      anchor: "middle",
      availableBounds: _tokenRegion(input, theme, row, index),
    },
  ];
}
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
      y: y - 10 + _stroke(theme),
      width: 445,
      height: (input.showValues ? 22 : 69) - _stroke(theme) * 2,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}
function _values(
  input: Input,
  theme: ResolvedVideoTheme,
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
        y: y - 10 + _stroke(theme),
        width: 210,
        height:
          index < input.rows.length - 1
            ? 69 - _stroke(theme) * 2
            : 600 - (y - 10 + _stroke(theme)),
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
) {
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
  const xs = positions.map((point) => {
    return point.x;
  });
  const ys = positions.map((point) => {
    return point.y;
  });
  const x = Math.max(circle.x, -Math.min(...xs));
  const y = Math.max(circle.y, -Math.min(...ys));
  return {
    x,
    y,
    width: Math.min(circle.x + circle.width, 960 - Math.max(...xs)) - x,
    height: Math.min(circle.y + circle.height, 600 - Math.max(...ys)) - y,
  };
}
function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    {
      slotId: "copy.before",
      above: ["copy.context"],
      left: ["copy.after"],
      below: ["rows.0.id"],
    },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      right: ["copy.before"],
      below: ["labels.plotted", "outcomes.plotted.count"],
    },
    {
      slotId: "labels.plotted",
      above: ["copy.after"],
      right: ["outcomes.plotted.count"],
    },
    {
      slotId: "outcomes.plotted.count",
      above: ["copy.after"],
      left: ["labels.plotted"],
    },
    {
      slotId: "labels.total",
      right: ["total"],
      above: [
        `rows.${input.rows.length - 1}.id`,
        ...(input.showValues
          ? [
              `rows.${input.rows.length - 1}.latitude`,
              `rows.${input.rows.length - 1}.longitude`,
            ]
          : []),
      ],
    },
    { slotId: "total", left: ["labels.total"] },
    ...input.rows.flatMap((row, index) => {
      return _rowRelations(input, row, index);
    }),
  ];
}
function _rowRelations(
  input: Input,
  row: Input["rows"][number],
  index: number,
): GeospatialTextNeighbors[] {
  const prefix = `rows.${index}`;
  const isPlotted =
    getCoordinateTriageGeometryFromInput({ input, row, index }).reason ===
    "plotted";
  return [
    {
      slotId: `${prefix}.id`,
      left: [`${prefix}.key`, ...(isPlotted ? [`${prefix}.reference`] : [])],
      below: input.showValues
        ? [`${prefix}.latitude`, `${prefix}.longitude`]
        : [],
    },
    ...(isPlotted
      ? [
          {
            slotId: `${prefix}.reference`,
            right: [`${prefix}.id`],
            left: [`${prefix}.key`],
          },
        ]
      : []),
    ...(input.showValues
      ? (["latitude", "longitude"] as const).map((field) => {
          return {
            slotId: `${prefix}.${field}`,
            above: [`${prefix}.id`],
            below:
              index === input.rows.length - 1
                ? ["labels.total", ...(field === "longitude" ? ["total"] : [])]
                : [],
            ...(field === "latitude"
              ? { right: [`${prefix}.longitude`] }
              : { left: [`${prefix}.latitude`] }),
          };
        })
      : []),
  ];
}
