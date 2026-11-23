import { getFontSizeFromStep } from "../../theme/getFontSizeFromStep";
import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import { getChartCounterRange } from "../legacy/getChartCounterRange";
import { makeDetailSimplificationFromInput } from "./makeDetailSimplificationFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./GeometryDetailBudget.schema";

const ITEM = "geometry-detail-budget";
/** Complete recursive-detail inventory at its authored fixed sizes. */
export function getDetailTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const result = makeDetailSimplificationFromInput(input);
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const slots: TextSlot[] = [
    label(["copy", "context"], input.copy.context, 40, 34, 880, 16, 2),
    label(["copy", "before"], input.copy.before, 40, 78, 400, 14, 3),
    label(["copy", "after"], input.copy.after, 480, 78, 440, 14, 3),
    ..._legends(input, theme),
    {
      ...label(["labels", "kept"], input.labels.kept, 480, 206, 340, 16, 3),
      availableBounds: { x: 480, y: 0, width: 440, height: 600 },
    },
    {
      ...label(
        ["labels", "removed"],
        input.labels.removed,
        480,
        270,
        340,
        16,
        3,
      ),
      availableBounds: { x: 480, y: 0, width: 440, height: 600 },
    },
    label(["labels", "unit"], input.labels.unit, 480, 334, 420, 14, 2),
    _countSlot(theme, "kept", result.keptIndices.length, 210),
    _countSlot(theme, "removed", result.removed.length, 274),
    _toleranceSlot(input, theme),
    ..._eventSlots(input, theme, result.events),
  ];
  return withGeospatialTextClearance(slots, _relations(result.events.length));
}
function _legends(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const stroke = theme.semantic.stroke.scale;
  const top = _getTraceTop(input, theme);
  return (["original", "simplified"] as const).map((field, index) => {
    const x = index ? 480 : 40;
    const halfStroke =
      ((index
        ? theme.semantic.stroke.emphasis
        : theme.semantic.stroke.default) *
        stroke) /
      2;
    return {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["labels", field],
        input.labels[field],
        x + 60,
        142,
        index ? 380 : 340,
        12,
        2,
      ),
      availableBounds: {
        x: x + 46 + halfStroke,
        y: 0,
        width: 960 - x - 46 - halfStroke,
        height: index ? 180 : top,
      },
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    };
  });
}
function _getTraceTop(input: Input, theme: ResolvedVideoTheme): number {
  const stroke = theme.semantic.stroke.scale;
  return (
    160 +
    Math.min(
      ...input.vertices.map((point) => {
        return point[1];
      }),
    ) *
      3.6 -
    Math.max(
      5,
      (theme.semantic.stroke.emphasis * stroke) / 2,
      (theme.semantic.stroke.default * stroke) / 2,
      (theme.semantic.stroke.hairline * stroke) / 2,
    )
  );
}
function _countSlot(
  theme: ResolvedVideoTheme,
  field: "kept" | "removed",
  count: number,
  y: number,
): SingleLineTextSlot {
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `vertices.${field}`,
    fieldPath: ["vertices"],
    text: String(count),
    x: 880,
    y,
    width: 440,
    anchor: "end",
    roleName: "question",
    inheritedFamily: true,
    availableBounds: { x: 480, y: 0, width: 440, height: 600 },
  });
  const range = getChartCounterRange({ theme, to: count });
  return Number.isSafeInteger(range.minimum) &&
    Number.isSafeInteger(range.maximum) &&
    range.maximum - range.minimum < 64
    ? {
        ...slot,
        envelopeTexts: Array.from(
          { length: range.maximum - range.minimum + 1 },
          (_, index) => {
            return String(range.minimum + index);
          },
        ),
      }
    : { ...slot, unsupportedNumericDomain: range };
}
function _toleranceSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: "tolerance",
    fieldPath: ["tolerance"],
    text: `≤ ${input.tolerance}`,
    x: 480,
    y: 382,
    width: 440,
    roleName: "body",
  });
  return {
    ...slot,
    fontSize: getFontSizeFromStep({
      fontSizes: theme.mantine.fontSizes,
      step: "md",
    }),
  };
}
function _relations(numEvents: number): GeospatialTextNeighbors[] {
  return [
    ..._headingRelations(),
    ..._ledgerRelations(numEvents),
    ..._eventRelations(numEvents),
  ];
}
function _headingRelations(): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    {
      slotId: "copy.before",
      above: ["copy.context"],
      below: ["labels.original"],
      right: ["copy.after"],
    },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      below: ["labels.simplified"],
      left: ["copy.before"],
    },
    {
      slotId: "labels.original",
      above: ["copy.before"],
      right: ["labels.simplified"],
    },
    {
      slotId: "labels.simplified",
      above: ["copy.after"],
      below: ["labels.kept", "vertices.kept"],
      left: ["labels.original"],
    },
  ];
}
function _ledgerRelations(numEvents: number): GeospatialTextNeighbors[] {
  return [
    {
      slotId: "labels.kept",
      above: ["labels.simplified"],
      below: ["labels.removed"],
      right: ["vertices.kept"],
    },
    {
      slotId: "labels.removed",
      above: ["labels.kept"],
      below: ["labels.unit"],
      right: ["vertices.removed"],
    },
    {
      slotId: "vertices.kept",
      above: ["labels.simplified"],
      left: ["labels.kept"],
      below: ["vertices.removed"],
    },
    {
      slotId: "vertices.removed",
      left: ["labels.removed"],
      above: ["vertices.kept"],
      below: ["labels.unit"],
    },
    {
      slotId: "labels.unit",
      above: ["labels.removed", "vertices.removed"],
      below: ["tolerance"],
    },
    {
      slotId: "tolerance",
      above: ["labels.unit"],
      below: numEvents ? ["events.0"] : [],
    },
  ];
}
function _eventRelations(numEvents: number): GeospatialTextNeighbors[] {
  return [
    ...Array.from({ length: numEvents }, (_, index) => {
      return {
        slotId: `events.${index}`,
        above: index > 1 ? [`events.${index - 2}`] : ["tolerance"],
        below: index + 2 < numEvents ? [`events.${index + 2}`] : [],
        ...(index % 2
          ? { left: [`events.${index - 1}`] }
          : { right: index + 1 < numEvents ? [`events.${index + 1}`] : [] }),
      };
    }),
  ];
}

function _eventSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  events: ReturnType<typeof makeDetailSimplificationFromInput>["events"],
): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return events.map((event, index) => {
    return {
      ...label(
        ["events", index],
        `${event.start + 1} → ${event.end + 1} · ${event.farthest + 1} : ${String(event.distance)} ${event.split ? ">" : "≤"} ${input.tolerance}`,
        480 + (index % 2) * 220,
        415 + Math.floor(index / 2) * 63,
        210,
        12,
        4,
      ),
      fieldPath: ["vertices"],
      availableBounds: {
        x: 480 + (index % 2) * 220,
        y: 0,
        width: 210,
        height: 600,
      },
    };
  });
}
