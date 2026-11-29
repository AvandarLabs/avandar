import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getPillTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import { getLegacyWidthFromText } from "../legacy/getLegacyWidthFromText/getLegacyWidthFromText";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  SingleLineTextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NodeTraversalInput } from "./NodeTraversal.schema";

/** Pure route shape and slot consumed by traversal preflight and drawing. */
export type TraversalRouteSummaryLayout = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}> &
  (
    | Readonly<{ kind: "pill"; slot: SingleLineTextSlot }>
    | Readonly<{ kind: "card"; slot: WrappedTextSlot }>
  );

type CardLayoutOptions = Readonly<{
  theme: ResolvedVideoTheme;
  text: string;
  x: number;
  width: number;
  identity: TextSlotIdentity;
}>;

function _getTextWidth(text: string, theme: ResolvedVideoTheme): number {
  const role = theme.semantic.text.graphic.pill;
  const style = getTextStyleFromTypeStyle({
    role,
    sizePx: role.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!style.ok) {
    return Infinity;
  }
  if (style.value.profile === "classic") {
    return getLegacyWidthFromText({
      text,
      fontSize: role.fontSize,
      mono: true,
    });
  }
  const run = getTextRunFromText({ text, style: style.value });
  return run.ok
    ? Math.max(
        run.value.advance,
        (run.value.inkBounds?.xMax ?? 0) -
          Math.min(0, run.value.inkBounds?.xMin ?? 0),
      ) + (role.strokeWidth ?? 0)
    : Infinity;
}

function _getLineCount(slot: WrappedTextSlot): number {
  const result = getStockTextLayoutFromSlot(slot);
  return result.ok
    ? result.value.profile === "classic"
      ? result.value.lines.length
      : result.value.layout.lines.length
    : 4;
}

function _getCardLayout({
  theme,
  text,
  x,
  width,
  identity,
}: CardLayoutOptions): TraversalRouteSummaryLayout {
  const card = theme.components.Card;
  const slot: WrappedTextSlot = {
    ...identity,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic.data,
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      fittedSize: 12,
    }),
    policy: "wrap",
    x: x + card.padding,
    y: 44 + card.textBaseline,
    width: width - card.padding * 2,
    maxLines: 4,
  };
  const lineCount = _getLineCount(slot);
  return {
    kind: "card",
    x,
    y: 44,
    width,
    text,
    slot,
    height:
      card.baseHeight +
      lineCount * Number((12 * (slot.role.lineHeight ?? 1.3)).toFixed(4)),
  };
}

/** Selects the classic-compatible badge or an actual-face wrapped card. */
export function getTraversalRouteSummaryLayout({
  input,
  theme,
}: StockTextSlotContext<NodeTraversalInput>): TraversalRouteSummaryLayout {
  const text = input.route
    .map((index) => {
      return input.nodes[index].label;
    })
    .join(" → ");
  const textWidth = _getTextWidth(text, theme);
  const width =
    textWidth <= 140
      ? 152
      : textWidth <= 356
        ? Math.ceil(textWidth + 20 - 1e-9)
        : 376;
  const x = 960 - theme.semantic.layout.graphic.margin - width;
  const identity = {
    item: "node-traversal",
    slotId: "header.route",
    fieldPath: ["route"],
    tokenPath: `text.graphic.${textWidth <= 356 ? "pill" : "data"}`,
  };
  if (textWidth <= 356) {
    return {
      kind: "pill",
      x,
      y: 44,
      width,
      height: theme.components.Pill.height,
      text,
      slot: getPillTextSlot({ theme, x, y: 44, width, text, identity }),
    };
  }
  return _getCardLayout({ theme, text, x, width, identity });
}
