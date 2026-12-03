import {
  getGeospatialLabelSlot,
  getGeospatialTextPaint,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import {
  getClassLegendGeometryFromIndex,
  getClassZonePositionFromIndex,
} from "./getClassGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./ChoroplethClassBreaks.schema";

const ITEM = "choropleth-class-breaks";
function _stroke(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
}
function _rough(theme: ResolvedVideoTheme): TextSlot["unsupportedGeometry"] {
  return theme.semantic.sketch.box.roughness ? "rough-shape" : undefined;
}
function _zoneSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const zone = input.zones[index];
  const { x, y } = getClassZonePositionFromIndex(index);
  return (
    [
      ["label", zone.label, y + 23, 3],
      [
        "value",
        zone.value === null ? input.noDataLabel : String(zone.value),
        y + 80,
        4,
      ],
    ] as const
  ).map(([field, text, baseline, maxLines]) => {
    return {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["zones", index, field],
        text,
        x + 10,
        baseline,
        116,
        12,
        maxLines,
      ),
      fieldPath:
        field === "value" && zone.value === null
          ? ["noDataLabel"]
          : ["zones", index, field],
      availableBounds: _zoneRegion(theme, index),
      unsupportedGeometry:
        _rough(theme) ||
        (theme.semantic.sketch.shape.roughness ? "rough-shape" : undefined),
    };
  });
}
function _zoneRegion(theme: ResolvedVideoTheme, index: number) {
  const { x, y, width, height } = getClassZonePositionFromIndex(index);
  const stroke = _stroke(theme);
  return {
    x: x + stroke,
    y: y + stroke,
    width: width - stroke * 2,
    height: height - stroke * 2,
  };
}
function _legendSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const panel = getClassLegendGeometryFromIndex(index);
  const fields = ["label", "unit", "lower", "upper", "missing"] as const;
  return fields.map((field, fieldIndex) => {
    const label = getGeospatialLabelSlot(
      theme,
      ITEM,
      ["schemes", index, field],
      _legendText(input, index, field),
      fieldIndex > 1 ? (fieldIndex === 4 ? 578 : 574) : 554,
      panel.y + [21, 78, 114, 150, 188][fieldIndex],
      fieldIndex > 1 ? (fieldIndex === 4 ? 322 : 326) : 346,
      fieldIndex ? 12 : 14,
      fieldIndex ? 2 : 3,
    );
    return {
      ...label,
      fieldPath:
        field === "unit"
          ? ["unitLabel"]
          : field === "missing"
            ? ["noDataLabel"]
            : ["schemes", index, field === "label" ? "label" : "breaks"],
      availableBounds: _legendRegion(label, theme, index, fieldIndex),
      unsupportedGeometry: _rough(theme),
    };
  });
}
function _legendRegion(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  index: number,
  fieldIndex: number,
) {
  const panel = getClassLegendGeometryFromIndex(index),
    stroke = _stroke(theme);
  const paint = getGeospatialTextPaint(slot);
  const corner = theme.semantic.corner.cell * theme.semantic.corner.scale;
  const inset = paint
    ? _roundedInset(panel, corner, paint.yMin - stroke, paint.yMax + stroke)
    : 0;
  const left = Math.max(
    panel.x + inset + stroke,
    fieldIndex > 1 ? (fieldIndex === 4 ? 568 : 564) + stroke : panel.x,
  );
  return {
    x: left,
    y: panel.y + stroke,
    width: panel.x + panel.width - inset - stroke - left,
    height: panel.height - stroke * 2,
  };
}
function _roundedInset(
  panel: ReturnType<typeof getClassLegendGeometryFromIndex>,
  radius: number,
  top: number,
  bottom: number,
): number {
  const rx = Math.min(radius, panel.width / 2),
    ry = Math.min(radius, panel.height / 2);
  if (!rx || !ry) {
    return 0;
  }
  // SVG clamps each axis separately. Expanding the complete text box by the
  // half-stroke certifies the centerline ellipse without guessing its offset.
  const distance = Math.max(
    0,
    panel.y + ry - top,
    bottom - (panel.y + panel.height - ry),
  );
  const ratio = Math.min(1, distance / ry);
  return rx * (1 - Math.sqrt(1 - ratio * ratio));
}
function _legendText(
  input: Input,
  index: number,
  field: "label" | "unit" | "lower" | "upper" | "missing",
): string {
  const scheme = input.schemes[index];
  return {
    label: scheme.label,
    unit: input.unitLabel,
    lower: `[${scheme.breaks[0]}, ${scheme.breaks[1]})`,
    upper: `[${scheme.breaks[1]}, ${scheme.breaks[2]}]`,
    missing: input.noDataLabel,
  }[field];
}
function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    { slotId: "copy.before", above: ["copy.context"], right: ["copy.after"] },
    { slotId: "copy.after", above: ["copy.context"], left: ["copy.before"] },
    ...input.zones.flatMap((_, index) => {
      return [
        { slotId: `zones.${index}.label`, below: [`zones.${index}.value`] },
        { slotId: `zones.${index}.value`, above: [`zones.${index}.label`] },
      ];
    }),
    ...input.schemes.flatMap((_, index) => {
      const fields = ["label", "unit", "lower", "upper", "missing"];
      return fields.map((field, fieldIndex) => {
        return {
          slotId: `schemes.${index}.${field}`,
          above: fieldIndex
            ? [`schemes.${index}.${fields[fieldIndex - 1]}`]
            : [],
          below:
            fieldIndex < fields.length - 1
              ? [`schemes.${index}.${fields[fieldIndex + 1]}`]
              : [],
        };
      });
    }),
  ];
}

/** Declares every choropleth label at full reveal for preflight and drawing. */
export function getChoroplethClassBreaksTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const stroke = _stroke(theme);
  const slots = [
    label(["copy", "context"], input.copy.context, 48, 28, 864, 14, 1),
    {
      ...label(["copy", "before"], input.copy.before, 48, 72, 440, 14, 3),
      availableBounds: {
        x: 0,
        y: 0,
        width: 542 - stroke,
        height: 154 - stroke,
      },
      unsupportedGeometry: _rough(theme),
    },
    {
      ...label(["copy", "after"], input.copy.after, 542, 72, 370, 14, 3),
      availableBounds: { x: 542, y: 0, width: 418, height: 130 - stroke },
      unsupportedGeometry: _rough(theme),
    },
    ...input.zones.flatMap((_, index) => {
      return _zoneSlots(input, theme, index);
    }),
    ...input.schemes.flatMap((_, index) => {
      return _legendSlots(input, theme, index);
    }),
  ];
  return withGeospatialTextClearance(slots, _relations(input));
}
