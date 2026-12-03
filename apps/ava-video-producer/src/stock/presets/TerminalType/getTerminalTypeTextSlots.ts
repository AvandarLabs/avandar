import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  PROMPT_SIZE,
  RESPONSE_SIZE,
  STEP_DETAIL_SIZE,
} from "../../graphics-code/TerminalType/TerminalType.constants";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import {
  getCodeTextSlot,
  getCodeWindowTitleSlot,
} from "../legacy/getCodeTextSlot";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { TerminalTypeInput } from "./TerminalType.schema";

/** Full reveal inventory, independent of the current typing/arrival frame. */
export function getTerminalTypeTextSlots({
  input,
  theme,
}: StockTextSlotContext<TerminalTypeInput>): readonly SingleLineTextSlot[] {
  const prompt = getTerminalPromptSlots({ input, theme });
  return [
    getTerminalHeadingSlot(theme),
    getCodeWindowTitleSlot({ item: "terminal-type", text: input.title, theme }),
    prompt.symbol,
    prompt.command,
    ...input.steps.flatMap((step, index) => {
      const slots = getTerminalStepSlots({ step, index, theme });
      return [slots.text, slots.detail];
    }),
    getTerminalResponseSlot({ text: input.response, theme }),
  ];
}
/** The authored study heading. */
export function getTerminalHeadingSlot(
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  return getEyebrowTextSlot({
    theme,
    text: getStockDisplayCopyFromDescriptor({
      descriptor: LEGACY_DISPLAY_COPY["terminal-type"].terminalType,
    }),
    identity: {
      item: "terminal-type",
      slotId: "displayCopy.terminalType",
      fieldPath: ["displayCopy", "terminalType"],
      tokenPath: "text.graphic.eyebrow",
    },
    availableBounds: { x: 0, y: 0, width: 960, height: 111 },
  });
}
/** Prompt clearance reserves the authored caret width at full reveal. */
export function getTerminalPromptSlots(
  options: TerminalInputOptions,
): Readonly<{ symbol: SingleLineTextSlot; command: SingleLineTextSlot }> {
  return {
    symbol: _getPromptSlot(options, true),
    command: _getPromptSlot(options, false),
  };
}
function _getPromptSlot(
  { input, theme }: TerminalInputOptions,
  isSymbol: boolean,
): SingleLineTextSlot {
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const top =
    164 +
    (theme.components.CodeWindow.dividerWidth * theme.semantic.stroke.scale) /
      2;
  return getCodeTextSlot({
    item: "terminal-type",
    slotId: isSymbol ? "prompt.symbol" : "command",
    fieldPath: ["command"],
    text: isSymbol ? "$" : input.command,
    theme,
    roleName: "field",
    size: PROMPT_SIZE,
    x: isSymbol ? 101 : 130,
    y: 211,
    width: isSymbol ? 29 : 730,
    availableBounds: {
      x: isSymbol ? 70 + inset : 130,
      y: top,
      width: isSymbol
        ? 130 - 70 - inset
        : Math.min(730, 890 - inset - 130 - (input.showCaret ? 14 : 0)),
      height: 245 - top,
    },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      theme.semantic.sketch.shape.roughness
        ? "rough-pill"
        : undefined,
    classicReference: isSymbol
      ? undefined
      : { fontId: "courier", fontSize: 22 },
    classicValidation: isSymbol ? { policy: "unbounded" } : undefined,
  });
}
/** Step baselines, detail column and check positions for TerminalStep. */
export function getTerminalStepSlots(options: TerminalStepOptions): Readonly<{
  text: SingleLineTextSlot;
  detail: SingleLineTextSlot;
  check: Readonly<{ x: number; y: number; size: number }>;
}> {
  return {
    text: _getStepSlot(options, false),
    detail: _getStepSlot(options, true),
    check: { x: 111, y: 267 + options.index * 54, size: 14 },
  };
}
function _getStepSlot(
  { step, index, theme }: TerminalStepOptions,
  isDetail: boolean,
): SingleLineTextSlot {
  const y = 274 + index * 54;
  const field = isDetail ? "detail" : "text";
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  return getCodeTextSlot({
    item: "terminal-type",
    slotId: `steps.${index}.${field}`,
    fieldPath: ["steps", index, field],
    text: step[field],
    theme,
    roleName: isDetail ? "lineNumber" : "code",
    size: isDetail ? STEP_DETAIL_SIZE : undefined,
    x: isDetail ? 851 : 139,
    y,
    anchor: isDetail ? "end" : "start",
    width: isDetail ? 45 : 621,
    availableBounds: {
      x: isDetail ? 806 : 139,
      y: y - 29,
      width: isDetail ? Math.min(45, 890 - inset - 806) : 667,
      height: 54,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference: { fontId: "courier", fontSize: isDetail ? 16 : 21 },
  });
}
type TerminalInputOptions = Readonly<{
  input: TerminalTypeInput;
  theme: ResolvedVideoTheme;
}>;
type TerminalStepOptions = Readonly<{
  step: TerminalTypeInput["steps"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>;
/** Response copy uses its actual tinted rectangle as the available region. */
export function getTerminalResponseSlot({
  text,
  theme,
}: Readonly<{ text: string; theme: ResolvedVideoTheme }>): SingleLineTextSlot {
  return getCodeTextSlot({
    item: "terminal-type",
    slotId: "response",
    fieldPath: ["response"],
    text,
    theme,
    roleName: "field",
    size: RESPONSE_SIZE,
    x: 114,
    y: 463,
    width: 732,
    availableBounds: getTerminalResponseRectangle(),
    classicReference: { fontId: "courier", fontSize: 20 },
  });
}

/** Tinted response region shared by preflight and TerminalResponse paint. */
export function getTerminalResponseRectangle(): StockTextRectangle {
  return { x: 96, y: 429, width: 768, height: 55 };
}
