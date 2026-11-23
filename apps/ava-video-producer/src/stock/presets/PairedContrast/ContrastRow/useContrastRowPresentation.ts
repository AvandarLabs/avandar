import { useContext } from "react";
import { Motion } from "../../../../motion";
import { getStockTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContrastGeometry } from "../ContrastGeometry";
import type {
  TextSlot,
  CheckedWrappedTextSlotContext,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PairedContrast.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  row: Input["criteria"][number];
  index: number;
  frame: number;
  accent: string;
  isFocused: boolean;
  showBrackets: boolean;
};
/** Frames between neighbouring criteria arriving. */
const ROW_STAGGER_FRAMES = 12;
function _getLabelsFromCriterion({
  row,
  y,
  color,
  slots,
  index,
}: {
  slots: readonly TextSlot[];
  index: number;
  row: Readonly<Input["criteria"][number]>;
  y: number;
  color: Readonly<{ text: string; textMuted: string }>;
}) {
  const getSlot = (field: string): CheckedWrappedTextSlotContext => {
    const slot = getStockTextSlot(slots, `criteria.${index}.${field}`);
    if (slot.policy === "single-line") {
      throw new Error("Expected wrapped contrast row");
    }
    return { ...slot, checked: true };
  };
  return [
    {
      text: row.label,
      slotContext: getSlot("label"),
      x: 480,
      y: y - 3,
      width: 144,
      fontSize: 14 as const,
      color: color.textMuted,
    },
    ...[row.leftText, row.rightText].map((text, side) => {
      return {
        text,
        slotContext: getSlot(side === 0 ? "leftText" : "rightText"),
        x: 224 + side * 512,
        y: y - 9,
        width: 288,
        fontSize: 18 as const,
        color: color.text,
      };
    }),
  ];
}

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  row: Options["row"];
  frame: Options["frame"];
  accent: Options["accent"];
  isFocused: Options["isFocused"];
  showBrackets: Options["showBrackets"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  y: number;
  stagger: number;
  entrance: number;
  labels: Array<
    | {
        slotContext: CheckedWrappedTextSlotContext;
        text: string;
        x: number;
        y: number;
        width: number;
        fontSize: 18;
        color: string;
      }
    | {
        slotContext: CheckedWrappedTextSlotContext;
        text: string;
        x: number;
        y: number;
        width: number;
        fontSize: 14;
        color: string;
      }
  >;
};

/**
 * Returns row position, entrance progress, stagger, and label slots for
 * `ContrastRow`.
 */
export function useContrastRowPresentation({
  row,
  index,
  frame,
  accent,
  isFocused,
  showBrackets,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing contrast text slots");
  }
  const y = ContrastGeometry.row(index);
  const stagger = index * motion.scaleStagger(ROW_STAGGER_FRAMES);
  const entrance = Motion.ramp({
    frame,
    at: 36 + stagger,
    dur: motion.hero,
    easing: motion.entrance.easing,
  });
  const labels = _getLabelsFromCriterion({
    row,
    y,
    color: tokens.color,
    slots,
    index,
  });
  return {
    row,
    frame,
    accent,
    isFocused,
    showBrackets,
    tokens,
    y,
    stagger,
    entrance,
    labels,
  };
}
