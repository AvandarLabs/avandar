import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getPositionedWordsFromInput } from "../../graphics-interface/WordReveal/getPositionedWordsFromInput";
import { WORD_MASKS } from "../../graphics-interface/WordReveal/WordReveal.constants";
import {
  getInterfaceHeaderSlots,
  getInterfaceTextSlot,
} from "../legacy/getInterfaceTextSlot";
import { getInterfaceTextSlotsWithClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { InterfaceTextClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import type { WordRevealInput } from "./WordReveal.schema";

function _getAuthoredSlots({
  input,
  theme,
}: StockTextSlotContext<WordRevealInput>): readonly SingleLineTextSlot[] {
  const item = "word-reveal";
  const copy = LEGACY_DISPLAY_COPY[item];
  return [
    ...getInterfaceHeaderSlots({
      item,
      theme,
      descriptor: copy.maskedWordReveal,
      name: "maskedWordReveal",
      x: 80,
      bottom: WORD_MASKS[0].y - WORD_MASKS[0].size,
    }),
    ...getPositionedWordsFromInput(input).map((word, index) => {
      const slot = _getWordSlot(theme, index, word);
      return { ...slot, fontSize: word.size };
    }),
    _getKineticTypographyOneWordAtATimeSlot(theme, copy),
    _getTranslationMaskFixedTypeSizeSlot(theme, copy),
  ];
}

function _getWordSlot(
  theme: ResolvedVideoTheme,
  index: number,
  word: ReturnType<typeof getPositionedWordsFromInput>[number],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "word-reveal",
    theme,
    slotId: `words.${index}.word`,
    fieldPath: ["words", index, "word"],
    text: word.word,
    roleName: "title",
    x: word.x,
    y: word.y,
    width: word.width,
    availableBounds: {
      x: word.x - 2,
      y: word.y - word.size,
      width: word.width,
      height: word.size + 8,
    },
    classicReference: { fontId: "arial", fontSize: word.size },
    classicValidation: undefined,
  });
}

function _getKineticTypographyOneWordAtATimeSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["word-reveal"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "word-reveal",
    theme,
    slotId: "displayCopy.kineticTypographyOneWordAtATime",
    fieldPath: ["displayCopy", "kineticTypographyOneWordAtATime"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.kineticTypographyOneWordAtATime,
    }),
    roleName: "label",
    x: 80,
    y: 506,
    width: 745,
    availableBounds: { x: 80, y: 454, width: 745, height: 146 },
  });
}

function _getTranslationMaskFixedTypeSizeSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["word-reveal"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "word-reveal",
    theme,
    slotId: "displayCopy.translationMaskFixedTypeSize",
    fieldPath: ["displayCopy", "translationMaskFixedTypeSize"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.translationMaskFixedTypeSize,
    }),
    roleName: "detail",
    x: 80,
    y: 550,
    width: 745,
    availableBounds: { x: 80, y: 454, width: 745, height: 146 },
  });
}

function _getClearances(): readonly InterfaceTextClearance[] {
  return [
    {
      slotId: "displayCopy.kineticTypographyOneWordAtATime",
      below: ["displayCopy.translationMaskFixedTypeSize"],
    },
    {
      slotId: "displayCopy.translationMaskFixedTypeSize",
      above: ["displayCopy.kineticTypographyOneWordAtATime"],
    },
  ];
}

/** Measures actual type inside fixed masks without moving or fitting words. */
export function getWordRevealTextSlots(
  context: StockTextSlotContext<WordRevealInput>,
): readonly SingleLineTextSlot[] {
  return getInterfaceTextSlotsWithClearance(
    _getAuthoredSlots(context),
    _getClearances(),
  );
}
