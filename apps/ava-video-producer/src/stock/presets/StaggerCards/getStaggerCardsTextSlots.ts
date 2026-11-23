import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getStaggerCardPosition } from "../../graphics-interface/StaggerCards/getStaggerCardPosition";
import {
  CARD_LABEL_SIZE,
  HEADING_SIZE,
} from "../../graphics-interface/StaggerCards/StaggerCards.constants";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import {
  getInterfaceHeaderSlots,
  getInterfaceTextSlot,
} from "../legacy/getInterfaceTextSlot";
import { getInterfaceTextSlotsWithClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import { hasVisibleInterfaceColor } from "../legacy/hasVisibleInterfaceColor";
import { LEGACY_ACCENT_HEX } from "../legacy/legacyAccentHex";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { InterfaceTextClearance } from "../legacy/getInterfaceTextSlotsWithClearance";
import type { StaggerCardsInput } from "./StaggerCards.schema";

/** Complete fixed card and repeated card-copy inventory before arrival. */
export function getStaggerCardsTextSlots(
  context: StockTextSlotContext<StaggerCardsInput>,
): readonly SingleLineTextSlot[] {
  return getInterfaceTextSlotsWithClearance(
    _getAuthoredSlots(context),
    _getClearances(context.input),
  );
}

function _getAuthoredSlots({
  input,
  theme,
}: StockTextSlotContext<StaggerCardsInput>): readonly SingleLineTextSlot[] {
  const item = "stagger-cards";
  const copy = LEGACY_DISPLAY_COPY[item];

  return [
    ...getInterfaceHeaderSlots({
      item,
      theme,
      descriptor: copy.staggeredAssembly,
      name: "staggeredAssembly",
    }),
    _getHeadingSlot(input, theme),
    ...input.cards.flatMap((card, index) => {
      const { x, y } = getStaggerCardPosition(index);
      const unsupportedGeometry = theme.semantic.sketch.box.roughness
        ? ("rough-pill" as const)
        : undefined;
      const inset =
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
      return [
        _getNumberSlot(theme, index, inset, unsupportedGeometry, x, y),
        _getLabelSlot(theme, index, card, inset, unsupportedGeometry, x, y),
        _getDetailSlot(
          theme,
          index,
          card,
          inset,
          unsupportedGeometry ??
            (_hasVisibleRoughCompletion(input, card, theme)
              ? "rough-shape"
              : undefined),
          x,
          y,
        ),
      ];
    }),
    _getConceptualCardsSlot(theme, copy),
    _getSiblingsArriveInSequenceSlot(theme, copy),
  ];
}

function _getHeadingSlot(
  input: StaggerCardsInput,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: "heading",
    fieldPath: ["heading"],
    text: input.heading,
    roleName: "title",
    size: HEADING_SIZE,
    x: 64,
    y: 111,
    width: 832,
    availableBounds: { x: 64, y: 0, width: 832, height: 151 },
    classicReference: { fontId: "arial", fontSize: 31 },
    classicValidation: undefined,
  });
}

function _getNumberSlot(
  theme: ResolvedVideoTheme,
  index: number,
  inset: number,
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
  x: number,
  y: number,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: `cards.${index}.number`,
    fieldPath: ["cards", index],
    text: `0${index + 1}`,
    roleName: "pill",
    x: x + 239,
    y: y + 43,
    anchor: "end",
    width: 180,
    availableBounds: {
      x: x + 59,
      y: y + inset,
      width: 205 - inset,
      height: 59 - inset,
    },
    unsupportedGeometry,
  });
}

function _getLabelSlot(
  theme: ResolvedVideoTheme,
  index: number,
  card: StaggerCardsInput["cards"][number],
  inset: number,
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
  x: number,
  y: number,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: `cards.${index}.label`,
    fieldPath: ["cards", index, "label"],
    text: card.label,
    roleName: "title",
    size: CARD_LABEL_SIZE,
    x: x + 22,
    y: y + 99,
    width: 214,
    availableBounds: {
      x: x + 22,
      y: y + 59,
      width: 242 - inset,
      height: 107 - inset,
    },
    classicReference: { fontId: "arial", fontSize: 26 },
    classicValidation: undefined,
    unsupportedGeometry,
  });
}

function _getDetailSlot(
  theme: ResolvedVideoTheme,
  index: number,
  card: StaggerCardsInput["cards"][number],
  inset: number,
  unsupportedGeometry: SingleLineTextSlot["unsupportedGeometry"],
  x: number,
  y: number,
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: `cards.${index}.detail`,
    fieldPath: ["cards", index, "detail"],
    text: card.detail,
    roleName: "secondary",
    x: x + 22,
    y: y + 130,
    width: 190,
    availableBounds: {
      x: x + 22,
      y: y + inset,
      width:
        203 -
        (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2,
      height: 166 - inset * 2,
    },
    classicReference: { fontId: "arial", fontSize: 16 },
    classicValidation: undefined,
    unsupportedGeometry,
  });
}

function _getConceptualCardsSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["stagger-cards"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: "displayCopy.conceptualCards",
    fieldPath: ["displayCopy", "conceptualCards"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.conceptualCards,
    }),
    roleName: "pill",
    x: 64,
    y: 554,
    width: 832,
    availableBounds: { x: 64, y: 505, width: 832, height: 95 },
  });
}

function _getSiblingsArriveInSequenceSlot(
  theme: ResolvedVideoTheme,
  copy: (typeof LEGACY_DISPLAY_COPY)["stagger-cards"],
): SingleLineTextSlot {
  return getInterfaceTextSlot({
    item: "stagger-cards",
    theme,
    slotId: "displayCopy.siblingsArriveInSequence",
    fieldPath: ["displayCopy", "siblingsArriveInSequence"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor: copy.siblingsArriveInSequence,
    }),
    roleName: "pill",
    x: 896,
    y: 554,
    anchor: "end",
    width: 832,
    availableBounds: { x: 64, y: 505, width: 832, height: 95 },
  });
}

function _getClearances(
  input: StaggerCardsInput,
): readonly InterfaceTextClearance[] {
  return [
    { slotId: "displayCopy.staggeredAssembly", below: ["heading"] },
    { slotId: "heading", above: ["displayCopy.staggeredAssembly"] },
    ...input.cards.flatMap((_, index) => {
      return [
        { slotId: `cards.${index}.label`, below: [`cards.${index}.detail`] },
        { slotId: `cards.${index}.detail`, above: [`cards.${index}.label`] },
      ];
    }),
    {
      slotId: "displayCopy.conceptualCards",
      right: ["displayCopy.siblingsArriveInSequence"],
    },
    {
      slotId: "displayCopy.siblingsArriveInSequence",
      left: ["displayCopy.conceptualCards"],
    },
  ];
}

function _hasVisibleRoughCompletion(
  input: StaggerCardsInput,
  card: StaggerCardsInput["cards"][number],
  theme: ResolvedVideoTheme,
): boolean {
  if (theme.semantic.sketch.shape.roughness === 0) {
    return false;
  }
  const { alpha, stroke } = theme.semantic;
  const color = getContentColorFromValue({
    value: card.color === LEGACY_ACCENT_HEX ? "accent" : card.color,
    options: { tokens: theme.semantic, accent: theme.semantic.color.accent },
  });
  const hasFill = Math.min(1, alpha.wash * alpha.washScale) > 0;
  const hasOutline = alpha.dimmed > 0 && stroke.hairline * stroke.scale > 0;
  const hasCheck =
    input.showChecks && theme.components.Check.strokeWidth * stroke.scale > 0;
  return hasVisibleInterfaceColor(color) && (hasFill || hasOutline || hasCheck);
}
