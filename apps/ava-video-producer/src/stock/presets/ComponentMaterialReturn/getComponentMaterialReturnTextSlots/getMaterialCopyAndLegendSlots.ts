import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { MATERIAL_RETURN_ITEM } from "../ComponentMaterialReturnTextGeometry";
import { getMaterialBalanceFromInput } from "../getMaterialBalanceFromInput";
import { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MaterialSlotContext } from "./getMaterialPartSlots";

const CAPTION_SPECS = [
  { key: "returned", x: 50, y: 70, width: 270 },
  { key: "output", x: 420, y: 70, width: 280 },
  { key: "reuse", x: 45, y: 120, width: 300 },
  { key: "repair", x: 380, y: 120, width: 300 },
  { key: "recycle", x: 730, y: 70, width: 210 },
  { key: "residue", x: 730, y: 160, width: 210 },
  { key: "replacement", x: 50, y: 170, width: 300 },
] as const;

function _createDecisionSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const specs = [
    {
      field: "actorLabel",
      text: input.decision.actorLabel,
      x: 45,
      width: 400,
    },
    {
      field: "actionLabel",
      text: input.decision.actionLabel,
      x: 500,
      width: 410,
    },
  ] as const;
  return specs.map(({ field, text, x, width }) => {
    return {
      ...getStockLabelSlot(
        theme,
        MATERIAL_RETURN_ITEM,
        ["decision", field],
        text,
        x,
        34,
        width,
        12,
        3,
      ),
      availableBounds: STOCK_TEXT_CANVAS,
    };
  });
}

function _createCaptionSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return CAPTION_SPECS.map(({ key, x, y, width }) => {
    return {
      ...getStockLabelSlot(
        theme,
        MATERIAL_RETURN_ITEM,
        ["copy", key],
        input.copy[key],
        x,
        y,
        width,
        12,
        3,
      ),
      availableBounds: STOCK_TEXT_CANVAS,
    };
  });
}

function _createLegendSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return getMaterialItemsFromInput(input).map((item, index) => {
    const fieldPath =
      index < input.parts.length
        ? (["parts", index, "label"] as const)
        : (["replacementInputs", index - input.parts.length, "label"] as const);
    return {
      ...getStockLabelSlot(
        theme,
        MATERIAL_RETURN_ITEM,
        fieldPath,
        `${index + 1}. ${item.label}`,
        45 + (index % 3) * 300,
        430 + Math.floor(index / 3) * 44,
        280,
        12,
        3,
      ),
      slotId: `legend.${index}`,
      availableBounds: STOCK_TEXT_CANVAS,
    };
  });
}

function _createFooterSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const { returned, replacement, recycle, residue, assembled } =
    getMaterialBalanceFromInput(input);
  const equation = input.showMassEquation
    ? [
        {
          ...getStockLabelSlot(
            theme,
            MATERIAL_RETURN_ITEM,
            ["copy", "unit"],
            `${returned} + ${replacement} = ${assembled} + ${recycle} + ${residue} ${input.copy.unit}`,
            45,
            566,
            865,
            12,
            1,
          ),
          slotId: "massEquation",
          availableBounds: STOCK_TEXT_CANVAS,
        },
      ]
    : [];
  const disclaimer: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      45,
      590,
      865,
      12,
      1,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [...equation, disclaimer];
}

/** Declares header, route-caption, legend, equation, and disclaimer slots. */
export function getMaterialCopyAndLegendSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  return [
    ..._createDecisionSlots(context),
    ..._createCaptionSlots(context),
    ..._createLegendSlots(context),
    ..._createFooterSlots(context),
  ];
}
