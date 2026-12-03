import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import {
  getKernelRadiusTextFromRadius,
  withKernelRadiusEnvelope,
} from "./getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./KernelDensitySpread.schema";

/** The fixed modeled-intensity qualifier painted by the kernel preset. */
export const KERNEL_QUALIFIER =
  "Zero modeled intensity does not establish zero population.";
const ITEM = "kernel-density-spread";
/** Declares the complete kernel text inventory and continuous radius states. */
export function getKernelDensitySpreadTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  return withGeospatialTextClearance(
    [..._labelSlots(input, theme), ..._rawSlots(input, theme)],
    _relations(),
  );
}
function _labelSlots(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return [
    label(["labels", "radius"], input.labels.radius, 610, 48, 310, 16, 3),
    _radiusSlot(input, theme),
    label(
      ["labels", "intensity"],
      input.labels.intensity,
      610,
      182,
      310,
      14,
      3,
    ),
    {
      ...label(["labels", "unit"], input.labels.unit, 610, 260, 310, 12, 3),
      availableBounds: { x: 610, y: 0, width: 350, height: 290 },
    },
    label(["labels", "points"], input.labels.points, 610, 365, 310, 12, 3),
    label(["displayCopy", "qualifier"], KERNEL_QUALIFIER, 610, 470, 310, 12, 4),
  ];
}
function _radiusSlot(input: Input, theme: ResolvedVideoTheme) {
  return withKernelRadiusEnvelope(
    getGeospatialLabelSlot(
      theme,
      ITEM,
      ["radii"],
      getKernelRadiusTextFromRadius(input.radii.final),
      610,
      122,
      310,
      20,
      1,
    ),
    input,
    theme,
  );
}
function _rawSlots(input: Input, theme: ResolvedVideoTheme): TextSlot[] {
  const raw = getGeospatialRawSlot.bind(null, theme);
  return [
    raw({
      item: ITEM,
      slotId: "legend.minimum",
      fieldPath: ["legendMaximum"],
      text: "0",
      x: 610,
      y: 325,
      width: 280,
      inheritedFamily: true,
      availableBounds: { x: 610, y: 302, width: 280, height: 298 },
    }),
    raw({
      item: ITEM,
      slotId: "legend.maximum",
      fieldPath: ["legendMaximum"],
      text: String(input.legendMaximum),
      x: 890,
      y: 325,
      width: 280,
      anchor: "end",
      inheritedFamily: true,
      availableBounds: { x: 610, y: 302, width: 280, height: 298 },
    }),
    raw({
      item: ITEM,
      slotId: "points.count",
      fieldPath: ["points"],
      text: String(input.points.length),
      x: 610,
      y: 438,
      width: 310,
      roleName: "body",
      inheritedFamily: true,
    }),
  ];
}
function _relations() {
  return [
    { slotId: "labels.radius", below: ["radii"] },
    { slotId: "radii", above: ["labels.radius"], below: ["labels.intensity"] },
    { slotId: "labels.intensity", above: ["radii"], below: ["labels.unit"] },
    { slotId: "labels.unit", above: ["labels.intensity"] },
    {
      slotId: "legend.minimum",
      right: ["legend.maximum"],
      below: ["labels.points"],
    },
    {
      slotId: "legend.maximum",
      left: ["legend.minimum"],
      below: ["labels.points"],
    },
    {
      slotId: "labels.points",
      above: ["legend.minimum", "legend.maximum"],
      below: ["points.count"],
    },
    {
      slotId: "points.count",
      above: ["labels.points"],
      below: ["displayCopy.qualifier"],
    },
    { slotId: "displayCopy.qualifier", above: ["points.count"] },
  ];
}
