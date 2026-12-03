import {
  getGeospatialTextPaint,
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import {
  getAreaReferenceGeometry,
  getAreaSiteGeometry,
} from "./getAreaGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { GeospatialTextNeighbors } from "../geospatial/geospatialTextSlots";
import type { Input } from "./ProportionalSymbolArea.schema";

const ITEM = "proportional-symbol-area";
function _stroke(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
}
function _rough(theme: ResolvedVideoTheme): TextSlot["unsupportedGeometry"] {
  return theme.semantic.sketch.shape.roughness ||
    theme.semantic.sketch.box.roughness
    ? "rough-shape"
    : undefined;
}
function _siteSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const site = input.sites[index];
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const availableBounds = {
    x: 448 + _stroke(theme),
    y: 0,
    width: 960 - 448 - _stroke(theme),
    height:
      466 - getAreaReferenceGeometry(input.areaPerUnit).radius - _stroke(theme),
  };
  return [
    {
      ...label(
        ["sites", index, "label"],
        `${index + 1} · ${site.label}`,
        516,
        171 + index * 68,
        396,
        14,
        2,
      ),
      availableBounds,
      unsupportedGeometry: _rough(theme),
    },
    {
      ...label(
        ["sites", index, "value"],
        `${site.value} ${input.unitLabel}`,
        516,
        210 + index * 68,
        396,
        12,
        2,
      ),
      availableBounds,
      unsupportedGeometry: _rough(theme),
    },
    _numberSlot(input, theme, index),
  ];
}
function _numberSlot(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot {
  const geometry = getAreaSiteGeometry(input.sites[index], input.areaPerUnit);
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `sites.${index}.number`,
    fieldPath: ["sites", index],
    text: String(index + 1),
    x: geometry.x,
    y: geometry.y + 4,
    width: geometry.radius * 2,
    anchor: "middle",
    inheritedFamily: true,
    unsupportedGeometry: _rough(theme),
  });
  const paint = getGeospatialTextPaint(slot);
  const radius = geometry.radius - _stroke(theme);
  const extent = paint
    ? Math.max(
        Math.abs(paint.xMin - geometry.x),
        Math.abs(paint.xMax - geometry.x),
      )
    : radius / Math.SQRT2;
  const vertical = Math.sqrt(Math.max(0, radius * radius - extent * extent));
  return {
    ...slot,
    availableBounds: {
      x: geometry.x - radius,
      y: geometry.y - vertical,
      width: radius * 2,
      height: vertical * 2,
    },
  };
}
function _legendSlots(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const reference = getAreaReferenceGeometry(input.areaPerUnit);
  return [
    {
      ...label(
        ["legend", "unit"],
        `1 ${input.unitLabel} = ${input.areaPerUnit} px²`,
        586,
        454,
        326,
        12,
        3,
      ),
      fieldPath: ["unitLabel"],
      availableBounds: {
        x: reference.x + reference.radius + _stroke(theme),
        y: 0,
        width: 960 - reference.x - reference.radius - _stroke(theme),
        height: 600,
      },
      unsupportedGeometry: _rough(theme),
    },
    ...(input.showRadiusComparison ? [_ratioSlot(input, theme)] : []),
  ];
}
function _ratioSlot(input: Input, theme: ResolvedVideoTheme): TextSlot {
  const reference = getAreaReferenceGeometry(input.areaPerUnit);
  const ratio = input.sites[1].value / input.sites[0].value;
  return {
    ...getGeospatialLabelSlot(
      theme,
      ITEM,
      ["legend", "ratio"],
      `A₂/A₁ = ${ratio} · r₂/r₁ = ${Math.sqrt(ratio)}`,
      516,
      526,
      396,
      12,
      3,
    ),
    fieldPath: ["sites"],
    availableBounds: {
      x: 516,
      y: reference.y + reference.radius + _stroke(theme),
      width: 444,
      height: 600 - reference.y - reference.radius - _stroke(theme),
    },
    unsupportedGeometry: _rough(theme),
  };
}
function _relations(input: Input): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    { slotId: "copy.before", above: ["copy.context"], right: ["copy.after"] },
    {
      slotId: "copy.after",
      above: ["copy.context"],
      left: ["copy.before"],
      below: ["sites.0.label"],
    },
    ...input.sites.flatMap((_, index) => {
      const prefix = `sites.${index}`;
      return [
        {
          slotId: `${prefix}.label`,
          above: index ? [`sites.${index - 1}.value`] : ["copy.after"],
          below: [`${prefix}.value`],
        },
        {
          slotId: `${prefix}.value`,
          above: [`${prefix}.label`],
          below:
            index < input.sites.length - 1
              ? [`sites.${index + 1}.label`]
              : ["legend.unit"],
        },
      ];
    }),
    {
      slotId: "legend.unit",
      above: [`sites.${input.sites.length - 1}.value`],
      below: input.showRadiusComparison ? ["legend.ratio"] : [],
    },
    ...(input.showRadiusComparison
      ? [{ slotId: "legend.ratio", above: ["legend.unit"] }]
      : []),
  ];
}

/** Declares all area-symbol text, including initially hidden ratio labels. */
export function getProportionalSymbolAreaTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const slots: TextSlot[] = [
    label(["copy", "context"], input.copy.context, 48, 28, 864, 14, 1),
    {
      ...label(["copy", "before"], input.copy.before, 48, 76, 400, 14, 3),
      availableBounds: { x: 0, y: 0, width: 516, height: 148 - _stroke(theme) },
      unsupportedGeometry: _rough(theme),
    },
    label(["copy", "after"], input.copy.after, 516, 76, 396, 14, 3),
    ...input.sites.flatMap((_, index) => {
      return _siteSlots(input, theme, index);
    }),
    ..._legendSlots(input, theme),
  ];
  return withGeospatialTextClearance(slots, _relations(input));
}
