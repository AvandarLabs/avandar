import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getWrappedSlotFromHint } from "../../textFit/getSlotFromFitHint";
import { useTextFitCollector } from "../../textFit/TextFitCollectorContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicFitText } from "./ClassicFitText";
import { GenericFitText } from "./GenericFitText";
import { type TextBounds, getFittedStockTextLayout } from "./wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";
/** Data for Props. */
type PropsResult = {
  /** Local geometry for the collector measurement. Ignored while drawing. */
  fit?: TextFitHint;
  x: number;
  y: number;
  color?: string;
  anchor?: "start" | "middle" | "end";
};
type Props = Omit<TextBounds, "role"> & PropsResult;
function _getFitTextSlot(
  props: Readonly<Props>,
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
  item: string,
) {
  const { text, fontSize, x, y, width, maxLines, fit } = props;
  return getWrappedSlotFromHint({
    item,
    role: data,
    tokenPath: "text.graphic.data",
    text,
    fontSize,
    x,
    y,
    width,
    maxLines,
    anchor: props.anchor ?? "start",
    normalizeWhitespace: props.normalizeWhitespace ?? false,
    breakLongWords: props.breakLongWords ?? false,
    hint: fit,
  });
}

function _checkHintedSlot(
  slot: ReturnType<typeof getWrappedSlotFromHint>,
): void {
  const checked = getStockTextLayoutFromSlot(slot);
  if (!checked.ok) {
    const issue = checked.issues[0];
    throw new Error(
      issue.message ??
        `Text slot ${issue.item}/${issue.slotId}: ${issue.reason}`,
    );
  }
}

function _getFitTextLayout(
  props: Readonly<Props>,
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
  collector: ReturnType<typeof useTextFitCollector>,
) {
  const { slotContext, fit } = props;
  if (
    collector &&
    !slotContext &&
    !fit?.skip &&
    !collector.report(_getFitTextSlot(props, data, collector.item)).ok
  ) {
    return undefined;
  }
  const hintedSlot =
    !collector && !slotContext && fit && !fit.skip
      ? _getFitTextSlot(props, data, "stock-graphic")
      : undefined;
  if (hintedSlot) {
    _checkHintedSlot(hintedSlot);
  }
  const { text, x, y, width, fontSize, maxLines } = props;
  return getFittedStockTextLayout({
    role: data,
    slotContext: slotContext ?? hintedSlot,
    x,
    y,
    text,
    width,
    fontSize,
    maxLines,
    anchor: props.anchor ?? "start",
    breakLongWords: props.breakLongWords ?? false,
    normalizeWhitespace: props.normalizeWhitespace ?? false,
  });
}

/**
 * Renders every authored word at one fixed size or fails before drawing.
 * The size is content, validated against measured widths; the family,
 * weight, tracking, colour, and line spacing come from the
 * `text.graphic.data` role. Generic roles paint exact measured source spans;
 * classic roles retain their frozen wrapping and SVG markup.
 */
export function FitText(props: Readonly<Props>): ReactNode {
  const { slotContext, fit, color } = props;
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const fitted = _getFitTextLayout(props, data, collector);
  if (!fitted) {
    return null;
  }
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={fitted}
        color={color ?? data.color}
        slotId={slotContext?.slotId ?? fit?.slotId}
      />
    );
  }
  return <ClassicFitText fitted={fitted} color={color ?? data.color} />;
}
