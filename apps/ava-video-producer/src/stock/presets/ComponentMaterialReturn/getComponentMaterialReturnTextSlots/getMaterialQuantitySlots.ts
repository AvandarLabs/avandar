import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { MATERIAL_RETURN_ITEM } from "../ComponentMaterialReturnTextGeometry";
import { getMaterialBalanceFromInput } from "../getMaterialBalanceFromInput";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MaterialSlotContext } from "./getMaterialPartSlots";

type QuantitySpec = Readonly<{
  key: "returned" | "replacement" | "assembled" | "recycle" | "residue";
  value: number;
  x: number;
  y: number;
  width: number;
}>;

function _createQuantitySlot(
  context: Readonly<MaterialSlotContext>,
  spec: QuantitySpec,
): WrappedTextSlot {
  const { input, theme } = context;
  return {
    ...getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["copy", "unit"],
      `${spec.value} ${input.copy.unit}`,
      spec.x,
      spec.y,
      spec.width,
      12,
      3,
    ),
    slotId: `quantities.${spec.key}`,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares quantity readout slots active once the 108-frame reveal starts. */
export function getMaterialQuantitySlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  const hasVisiblePose = timeline.some((pose) => {
    return pose.quantitiesVisible;
  });
  if (!hasVisiblePose) {
    return [];
  }
  const balance = getMaterialBalanceFromInput(input);
  const specs: readonly QuantitySpec[] = [
    { key: "returned", value: balance.returned, x: 50, y: 350, width: 270 },
    {
      key: "replacement",
      value: balance.replacement,
      x: 50,
      y: 395,
      width: 270,
    },
    {
      key: "assembled",
      value: context.assembled,
      x: 420,
      y: 350,
      width: 280,
    },
    { key: "recycle", value: balance.recycle, x: 730, y: 120, width: 210 },
    { key: "residue", value: balance.residue, x: 730, y: 212, width: 210 },
  ];
  return specs.map((spec) => {
    return _createQuantitySlot(context, spec);
  });
}
