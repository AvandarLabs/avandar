import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  getGeospatialTextPaint,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import {
  getBufferMapBounds,
  getBufferResultPoint,
} from "./getBufferMapGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./DistanceBufferEnvelope.schema";

const ITEM = "distance-buffer-envelope";
/** Source-order inclusion is shared by text layout and result drawing. */
export function getBufferIncludedLocations(input: Input): ReadonlyArray<
  Readonly<{
    location: Input["locations"][number];
    index: number;
  }>
> {
  return input.locations
    .map((location, index) => {
      return { location, index };
    })
    .filter(({ location }) => {
      return (
        Math.hypot(location.x - input.origin.x, location.y - input.origin.y) <=
        input.radiusUnits
      );
    });
}
/** Fixed authored text geometry, including initially hidden result keys. */
export function getBufferTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const slots = [
    ..._headings(input, theme),
    ...input.locations.flatMap((_, index) => {
      return _location(input, theme, index);
    }),
  ];
  return withGeospatialTextClearance(
    _withMapColumnClearance(input, theme, slots),
    _relations(input),
  );
}
function _headings(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return [
    label(["copy", "context"], input.copy.context, 40, 30, 880, 16, 2),
    label(["labels", "qualifier"], input.labels.qualifier, 40, 78, 880, 14, 2),
    _mapHeader(
      label(["origin", "label"], input.origin.label, 40, 128, 370, 12, 2),
      input,
      theme,
    ),
    label(["copy", "source"], input.copy.source, 448, 128, 230, 12, 4),
    label(["copy", "result"], input.copy.result, 700, 128, 230, 12, 4),
    _mapHeader(
      label(["radiusUnits"], `r = ${input.radiusUnits}`, 40, 170, 290, 12, 1),
      input,
      theme,
    ),
    label(["labels", "unit"], input.labels.unit, 448, 200, 230, 12, 4),
    label(["labels", "inside"], input.labels.inside, 700, 200, 230, 12, 4),
    {
      ...label(
        ["labels", "outside"],
        input.labels.outside,
        60,
        580,
        860,
        12,
        1,
      ),
      ..._mapClearance(input, theme, true),
    },
    _ratioSlot(input, theme),
  ];
}
function _mapHeader(
  slot: TextSlot,
  input: Input,
  theme: ResolvedVideoTheme,
): TextSlot {
  return { ...slot, ..._mapClearance(input, theme) };
}
function _mapClearance(
  input: Input,
  theme: ResolvedVideoTheme,
  isBelow = false,
) {
  const bounds = getBufferMapBounds(input, theme);
  return {
    availableBounds: isBelow
      ? { x: 45, y: bounds.bottom, width: 915, height: 600 - bounds.bottom }
      : { x: 40, y: 0, width: 376, height: bounds.top },
    unsupportedGeometry: _roughMap(theme),
  };
}
function _roughMap(theme: ResolvedVideoTheme): TextSlot["unsupportedGeometry"] {
  return theme.semantic.sketch.box.roughness ||
    theme.semantic.sketch.shape.roughness
    ? "rough-shape"
    : undefined;
}
function _withMapColumnClearance(
  input: Input,
  theme: ResolvedVideoTheme,
  slots: readonly TextSlot[],
): readonly TextSlot[] {
  const sources = new Set(
    input.locations.flatMap((_, index) => {
      return _sourceFields(input, index);
    }),
  );
  const x = Math.max(440, getBufferMapBounds(input, theme).right);
  return slots.map((slot) => {
    return sources.has(slot.slotId)
      ? {
          ...slot,
          availableBounds: { x, y: 0, width: 678 - x, height: 600 },
          unsupportedGeometry: _roughMap(theme),
        }
      : slot;
  });
}
function _ratioSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const clearance = _mapClearance(input, theme);
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: "locations.ratio",
    fieldPath: ["locations"],
    text: `${getBufferIncludedLocations(input).length}/${input.locations.length}`,
    x: 400,
    y: 170,
    width: 376,
    anchor: "end",
    inheritedFamily: true,
    ...clearance,
    availableBounds: clearance.availableBounds,
  });
}
/** Euclidean distance retained at complete source precision. */
export function getBufferDistance(
  input: Input,
  location: Input["locations"][number],
): number {
  return Math.hypot(location.x - input.origin.x, location.y - input.origin.y);
}
function _sourceRawSlot(
  theme: ResolvedVideoTheme,
  index: number,
  field: string,
  text: string,
  x: number,
  width: number,
  anchor?: "end",
): SingleLineTextSlot {
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `locations.${index}.${field}`,
    fieldPath:
      field === "distance" ? ["locations", index, "x"] : ["locations", index],
    text,
    x,
    y: 282 + index * 48,
    width,
    anchor,
    inheritedFamily: true,
    availableBounds: { x: 440, y: 0, width: 238, height: 600 },
  });
}
function _location(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const location = input.locations[index];
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return [
    _sourceRawSlot(theme, index, "number", String(index + 1), 440, 238),
    {
      ...label(
        ["locations", index, "label"],
        location.label,
        466,
        282 + index * 48,
        140,
        12,
        3,
      ),
      availableBounds: { x: 466, y: 0, width: 140, height: 600 },
    },
    ...(input.showDistances
      ? [
          _sourceRawSlot(
            theme,
            index,
            "distance",
            String(Number(getBufferDistance(input, location).toPrecision(4))),
            670,
            238,
            "end",
          ),
        ]
      : []),
    ..._resultSlots(input, theme, index),
  ];
}
function _resultSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const ledgerIndex = getBufferIncludedLocations(input).findIndex((entry) => {
    return entry.index === index;
  });
  if (ledgerIndex < 0) return [];
  return [
    {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["locations", index, "result"],
        input.locations[index].label,
        720,
        282 + ledgerIndex * 48,
        200,
        12,
        3,
      ),
      fieldPath: ["locations", index, "label"],
      availableBounds: {
        x: 708,
        y: 0,
        width: 222,
        height: 600,
      },
    },
    _keySlot(theme, index, ledgerIndex),
  ];
}
function _keySlot(
  theme: ResolvedVideoTheme,
  index: number,
  ledgerIndex: number,
): SingleLineTextSlot {
  const { x, y: centerY } = getBufferResultPoint(ledgerIndex);
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `locations.${index}.key`,
    fieldPath: ["locations", index],
    text: String(index + 1),
    x,
    y: centerY + 4,
    width: 16,
    anchor: "middle",
    inheritedFamily: true,
  });
  const paint = getGeospatialTextPaint(slot);
  const extent = paint
    ? Math.max(Math.abs(paint.xMin - x), Math.abs(paint.xMax - x))
    : 8;
  const vertical = Math.sqrt(Math.max(0, 64 - extent * extent));
  return {
    ...slot,
    availableBounds: {
      x: x - 8,
      y: centerY - vertical,
      width: 16,
      height: vertical * 2,
    },
  };
}
function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    ..._headingRelations(),
    ..._railRelations(input),
    ..._resultRelations(input),
    ...input.locations.flatMap((_, index) => {
      return _sourceRelations(input, index);
    }),
  ];
}
function _headingRelations(): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["labels.qualifier"] },
    {
      slotId: "labels.qualifier",
      above: ["copy.context"],
      below: ["origin.label", "copy.source", "copy.result"],
    },
    {
      slotId: "origin.label",
      above: ["labels.qualifier"],
      below: ["radiusUnits"],
      right: ["copy.source"],
    },
    {
      slotId: "radiusUnits",
      above: ["origin.label"],
      right: ["locations.ratio"],
    },
    {
      slotId: "locations.ratio",
      above: ["labels.qualifier"],
      left: ["radiusUnits", "origin.label"],
    },
  ];
}
function _railRelations(input: Input): GeospatialTextNeighbors[] {
  return [
    {
      slotId: "copy.source",
      above: ["labels.qualifier"],
      below: ["labels.unit"],
      right: ["copy.result"],
    },
    {
      slotId: "copy.result",
      above: ["labels.qualifier"],
      below: ["labels.inside"],
      left: ["copy.source"],
    },
    {
      slotId: "labels.unit",
      above: ["copy.source"],
      below: ["locations.0.label"],
      right: ["labels.inside"],
    },
    {
      slotId: "labels.inside",
      above: ["copy.result"],
      below: getBufferIncludedLocations(input)
        .slice(0, 1)
        .map(({ index }) => {
          return `locations.${index}.result`;
        }),
      left: ["labels.unit"],
    },
  ];
}
function _sourceFields(input: Input, index: number): string[] {
  return [
    `locations.${index}.number`,
    `locations.${index}.label`,
    ...(input.showDistances ? [`locations.${index}.distance`] : []),
  ];
}
function _sourceRelations(
  input: Input,
  index: number,
): GeospatialTextNeighbors[] {
  const above = index ? _sourceFields(input, index - 1) : ["labels.unit"];
  const below =
    index < input.locations.length - 1
      ? _sourceFields(input, index + 1)
      : ["labels.outside"];
  return [
    {
      slotId: `locations.${index}.number`,
      above,
      below,
      right: [
        `locations.${index}.label`,
        ...(input.showDistances ? [`locations.${index}.distance`] : []),
      ],
    },
    {
      slotId: `locations.${index}.label`,
      above,
      below,
      left: [`locations.${index}.number`],
      right: input.showDistances ? [`locations.${index}.distance`] : [],
    },
    ...(input.showDistances
      ? [
          {
            slotId: `locations.${index}.distance`,
            above,
            below,
            left: [`locations.${index}.number`, `locations.${index}.label`],
          },
        ]
      : []),
  ];
}
function _resultRelations(input: Input): GeospatialTextNeighbors[] {
  const included = getBufferIncludedLocations(input);
  return included.map(({ index }, position) => {
    return {
      slotId: `locations.${index}.result`,
      above: position
        ? [`locations.${included[position - 1].index}.result`]
        : ["labels.inside"],
      below:
        position < included.length - 1
          ? [`locations.${included[position + 1].index}.result`]
          : ["labels.outside"],
    };
  });
}
