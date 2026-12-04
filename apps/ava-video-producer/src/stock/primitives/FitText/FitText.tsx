import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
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

/** Everything a fitted layout depends on: all props but the colour. */
type LayoutProps = Omit<Props, "color">;

type DataRole = ReturnType<
  typeof GraphicThemeHooks.useGraphicTokens
>["text"]["graphic"]["data"];

type FitTextSlotOptions = {
  props: Readonly<LayoutProps>;
  data: DataRole;
  item: string;
};

type FitTextLayoutOptions = {
  props: Readonly<LayoutProps>;
  data: DataRole;
  collector: ReturnType<typeof useTextFitCollector>;
};

function _getFitTextSlot({
  props,
  data,
  item,
}: Readonly<FitTextSlotOptions>): ReturnType<typeof getWrappedSlotFromHint> {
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

function _getFitTextLayout({
  props,
  data,
  collector,
}: Readonly<FitTextLayoutOptions>) {
  const { slotContext, fit } = props;
  if (
    collector &&
    !slotContext &&
    !fit?.skip &&
    !collector.report(_getFitTextSlot({ props, data, item: collector.item })).ok
  ) {
    return undefined;
  }
  const hintedSlot =
    !collector && !slotContext && fit && !fit.skip
      ? _getFitTextSlot({ props, data, item: "stock-graphic" })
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
 * The size is content, validated against measured widths. The family,
 * weight, tracking, colour, and line spacing come from the
 * `text.graphic.data` role. Generic roles paint exact measured source spans.
 * Classic roles retain their frozen wrapping and SVG markup.
 */
export function FitText({ color, ...layoutProps }: Readonly<Props>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const fitted = _getFitTextLayout({ props: layoutProps, data, collector });
  if (!fitted) {
    return null;
  }
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={fitted}
        color={color ?? data.color}
        slotId={layoutProps.slotContext?.slotId ?? layoutProps.fit?.slotId}
      />
    );
  }
  return <ClassicFitText fitted={fitted} color={color ?? data.color} />;
}
