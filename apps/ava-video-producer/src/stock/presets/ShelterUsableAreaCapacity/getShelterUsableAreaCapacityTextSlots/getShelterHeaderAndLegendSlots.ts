import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { SHELTER_CAPACITY_ITEM } from "../ShelterUsableAreaCapacityTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

type HeaderLegendOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
};

type SlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
}>;

const ROLES = ["sleeping", "circulation", "storage", "closed"] as const;

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: SlotSpec,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    SHELTER_CAPACITY_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
}

function _getRoleLegendSpecs(
  input: Readonly<Input>,
  roleAreas: Readonly<Record<string, number>>,
): SlotSpec[] {
  return ROLES.flatMap((role, index): SlotSpec[] => {
    const y = 80 + index * 60;
    return [
      {
        path: ["roleLegend", role, "index"],
        text: String(index + 1),
        x: 480,
        y,
        width: 24,
        size: 12,
        maxLines: 1,
      },
      {
        path: ["copy", role],
        text: input.copy[role],
        x: 515,
        y,
        width: 310,
        size: 12,
        maxLines: 4,
      },
      {
        path: ["roleLegend", role, "area"],
        text: String(roleAreas[role]),
        x: 850,
        y,
        width: 70,
        size: 14,
        maxLines: 1,
      },
    ];
  });
}

function _getHeaderSpecs(input: Readonly<Input>, gross: number): SlotSpec[] {
  return [
    {
      path: ["copy", "context"],
      text: input.copy.context,
      x: 60,
      y: 30,
      width: 840,
      size: 14,
      maxLines: 2,
    },
    {
      path: ["copy", "gross"],
      text: input.copy.gross,
      x: 60,
      y: 80,
      width: 330,
      size: 12,
      maxLines: 3,
    },
    {
      path: ["values", "gross"],
      text: String(gross),
      x: 410,
      y: 80,
      width: 70,
      size: 14,
      maxLines: 1,
    },
  ];
}

/**
 * Declares base context, gross area, and four-role legend text slots for
 * `shelter-usable-area-capacity` prior to neighbor and obstacle clearance.
 */
export function getShelterHeaderAndLegendSlots({
  input,
  theme,
}: Readonly<HeaderLegendOptions>): WrappedTextSlot[] {
  const { gross, roleAreas } = getCapacityFromFloorTiles(input);
  return [
    ..._getHeaderSpecs(input, gross),
    ..._getRoleLegendSpecs(input, roleAreas),
  ].map((spec) => {
    return _createBaseSlot(theme, spec);
  });
}
