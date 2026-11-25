import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getDrillParentCompartmentSlots,
  getDrillSubgroupCompartmentSlots,
} from "./getDrillCompartmentSlots";
import { getDrillDetailHeaderSlots } from "./getDrillDetailHeaderSlots";
import { getDrillRecordSlots } from "./getDrillRecordSlots";
import { getDrillTopSlots } from "./getDrillTopSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../NestedDrilldownWindow.schema";

type NestedDrilldownSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _getDrillClearances(input: Readonly<Input>): StockTextNeighbors[] {
  const pathIds = input.selectionPath.map((_value, index) => {
    return `selectionPath.${index}`;
  });
  const breadcrumbRow = ["labels.root", ...pathIds];
  return [
    {
      slotId: "labels.title",
      below: [...breadcrumbRow, "contextHeading"],
    },
    {
      slotId: "labels.root",
      above: ["labels.title"],
      below: ["contextHeading"],
      right: pathIds,
    },
    ...pathIds.map((slotId, index) => {
      return {
        slotId,
        above: ["labels.title"],
        below: ["contextHeading"],
        left: ["labels.root", ...pathIds.slice(0, index)],
        right: pathIds.slice(index + 1),
      };
    }),
    {
      slotId: "contextHeading",
      above: [...breadcrumbRow, "labels.title"],
    },
    ...(input.selectionPath.length === 2
      ? [
          { slotId: "labels.detail", right: ["dimensions.1"] },
          { slotId: "dimensions.1", left: ["labels.detail"] },
        ]
      : []),
  ];
}

/**
 * Declares every painted text slot of `NestedDrilldownWindow` in pure Node
 * without mounting React, shared by `nestedDrilldownWindowContract` and the
 * renderer.
 */
export function getNestedDrilldownTextSlots({
  input,
  theme,
}: Readonly<NestedDrilldownSlotContext>): TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getDrillTopSlots(input, theme),
    ...getDrillParentCompartmentSlots(input, theme),
    ...getDrillDetailHeaderSlots(input, theme),
    ...getDrillSubgroupCompartmentSlots(input, theme),
    ...getDrillRecordSlots(input, theme),
  ];
  return [...withStockTextClearance(rawSlots, _getDrillClearances(input))];
}
