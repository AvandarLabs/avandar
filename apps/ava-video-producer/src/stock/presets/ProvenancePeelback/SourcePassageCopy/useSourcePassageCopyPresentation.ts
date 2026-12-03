import { useContext } from "react";
import { getStockTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../ProvenancePeelback.schema.ts";
import type { ComponentProps } from "react";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  source: Input["sources"][number];
  sourceIndex: number;
  selected: boolean;
  showLocators: boolean;
  height: number;
  accent: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  source: Options["source"];
  height: Options["height"];
  slots: Array<ComponentProps<typeof FitText>>;
};

function _getOptionalCheckedSlot(
  slots: readonly TextSlot[] | undefined,
  slotId: string,
): CheckedWrappedTextSlotContext {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, slotId);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${slotId}`);
  }
  return { ...slot, checked: true };
}

function _buildLocatorFitSlot(
  locator: string,
  color: string,
  slotContext: CheckedWrappedTextSlotContext,
): ComponentProps<typeof FitText> {
  return {
    text: locator,
    x: 16,
    y: 64,
    width: 368,
    fontSize: 12 as const,
    maxLines: 1,
    color,
    slotContext,
  };
}

/**
 * Returns source title, optional locator, and passage text slots for
 * `SourcePassageCopy`.
 */
export function useSourcePassageCopyPresentation(
  options: Readonly<Options>,
): Presentation {
  const { source, sourceIndex, selected, showLocators, height, accent } =
    options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const allSlots = useContext(StockTextSlotsContext);
  const titleSlot = useStockWrappedTextSlot(`sources.${sourceIndex}.title`);
  const excerptSlot = useStockWrappedTextSlot(`sources.${sourceIndex}.excerpt`);
  const locatorSlot = showLocators
    ? _getOptionalCheckedSlot(allSlots, `sources.${sourceIndex}.locator`)
    : undefined;
  const slots: Array<ComponentProps<typeof FitText>> = [
    {
      text: source.title,
      x: 16,
      y: 26,
      width: 368,
      fontSize: 14 as const,
      maxLines: 2,
      color: selected ? accent : tokens.color.text,
      slotContext: titleSlot,
    },
    ...(locatorSlot
      ? [
          _buildLocatorFitSlot(
            source.locator,
            tokens.color.textMuted,
            locatorSlot,
          ),
        ]
      : []),
    {
      text: source.excerpt,
      x: 16,
      y: selected ? 92 : 82,
      width: 368,
      fontSize: 14 as const,
      maxLines: 8,
      slotContext: excerptSlot,
    },
  ];
  return { source, height, slots };
}
