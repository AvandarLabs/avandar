import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  buildOwnBoundsIssuesMessage,
  getTextFitInsideOwnBounds,
} from "../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { usePaintMeasuredTextFit } from "../../textFit/usePaintMeasuredTextFit";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicFitText } from "./ClassicFitText";
import { GenericFitText } from "./GenericFitText";
import { type TextBounds, getFittedStockTextLayout } from "./wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";
/** Data for Props. */
type PropsResult = {
  /** Slot identity and local geometry for fit checks. */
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
  isPaintMeasured: ReturnType<typeof usePaintMeasuredTextFit>;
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

function _getCheckedLayout(
  slot: ReturnType<typeof getWrappedSlotFromHint>,
  checksOwnBounds: boolean,
) {
  const checked = checksOwnBounds
    ? getTextFitInsideOwnBounds(slot)
    : getStockTextLayoutFromSlot(slot);
  if (!checked.ok) {
    if (checksOwnBounds) {
      throw new Error(
        `Text slot ${buildOwnBoundsIssuesMessage(checked.issues)}`,
      );
    }
    const issue = checked.issues[0];
    throw new Error(
      issue.message ??
        `Text slot ${issue.item}/${issue.slotId}: ${issue.reason}`,
    );
  }
  return checked.value;
}

function _getFitTextLayout({
  props,
  data,
  collector,
  isPaintMeasured,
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
  const drawingSlot =
    !collector && !slotContext && !fit?.skip && (fit || isPaintMeasured)
      ? _getFitTextSlot({ props, data, item: "stock-graphic" })
      : undefined;
  if (drawingSlot) {
    const checkedLayout = _getCheckedLayout(
      drawingSlot,
      isPaintMeasured !== false,
    );
    if (isPaintMeasured !== false) {
      return checkedLayout;
    }
  }
  return getFittedStockTextLayout({
    ...props,
    role: data,
    slotContext: slotContext ?? drawingSlot,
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
  const isPaintMeasured = usePaintMeasuredTextFit();
  const fitted = _getFitTextLayout({
    props: layoutProps,
    data,
    collector,
    isPaintMeasured,
  });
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
