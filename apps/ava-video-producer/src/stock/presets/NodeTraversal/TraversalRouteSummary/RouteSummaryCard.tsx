import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { Card } from "../../../graphics-common/Card";
import { FitText } from "../../../primitives/FitText/FitText";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getStrokeInsetFromPaint } from "../../../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARD_FONT_SIZE,
  CARD_MAX_LINES,
  CARD_WIDTH,
  SUMMARY_TOP,
} from "./TraversalRouteSummary.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

/** The Card component values the summary layout depends on. */
type RouteSummaryCardMetrics = Readonly<{
  padding: number;
  baseHeight: number;
  textBaseline: number;
  radius: number;
  strokeAlpha: number;
}>;
type Props = Readonly<{
  label: string;
  reserveLabel: string;
  accent: string;
  right: number;
  card: RouteSummaryCardMetrics;
}>;
type RouteCardFitOptions = {
  hint: TextFitHint;
  x: number;
  height: number;
  card: RouteSummaryCardMetrics;
  accent: string;
};
type MeasuredCard = {
  x: number;
  height: number;
  textProps: Pick<
    ComponentProps<typeof FitText>,
    "x" | "y" | "width" | "fontSize" | "maxLines" | "text"
  >;
  hint: TextFitHint;
  hasMeasured: boolean;
};

type Tokens = ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
type Shapes = ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;

function _getReserveSlot({
  textProps,
  reserveLabel,
  tokens,
  hint,
}: Readonly<{
  textProps: MeasuredCard["textProps"];
  reserveLabel: string;
  tokens: Tokens;
  hint: TextFitHint;
}>) {
  return getWrappedSlotFromHint({
    ...textProps,
    text: reserveLabel,
    item: "node-traversal",
    tokenPath: "text.graphic.data",
    role: tokens.text.graphic.data,
    normalizeWhitespace: false,
    breakLongWords: false,
    hint,
  });
}

type CardContainerOptions = {
  x: number;
  height: number;
  card: RouteSummaryCardMetrics;
  accent: string;
  shapes: Shapes;
};

/**
 * The one card outline both fit paths measure against: the reserved slot
 * the collector reports and the hint the painted text carries, so a card
 * change can never update one copy and leave the other stale.
 */
function _getCardContainer({
  x,
  height,
  card,
  accent,
  shapes,
}: Readonly<CardContainerOptions>) {
  return {
    left: x,
    top: SUMMARY_TOP,
    width: CARD_WIDTH,
    height,
    radius: shapes.corner(card.radius),
    stroke: getStrokeInsetFromPaint({
      inset: 0.5,
      opacity: card.strokeAlpha,
      color: accent,
    }),
  };
}

type WithCardContainerOptions = CardContainerOptions & {
  slot: ReturnType<typeof _getReserveSlot>;
};

function _withCardContainer(options: Readonly<WithCardContainerOptions>) {
  return withContainer({
    slot: options.slot,
    container: _getCardContainer(options),
  });
}

function useRouteSummaryText({
  label,
  reserveLabel,
  accent,
  right,
  card,
}: Props): MeasuredCard {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const collector = useTextFitCollector();
  const x = right - CARD_WIDTH;
  const textProps = {
    x: x + card.padding,
    y: SUMMARY_TOP + card.textBaseline,
    width: CARD_WIDTH - card.padding * 2,
    fontSize: CARD_FONT_SIZE,
    maxLines: CARD_MAX_LINES,
    text: label,
  } as const;
  const hint = {
    slotId: "header.route",
    fieldPath: ["route"],
    unsupportedGeometry: tokens.sketch.box.roughness ? "rough-pill" : undefined,
  } as const;
  const slot = _getReserveSlot({ textProps, reserveLabel, tokens, hint });
  const reserved = getStockTextLayoutFromSlot(slot);
  const numLines = reserved.ok
    ? getTextLinesFromLayout(reserved.value).length
    : CARD_MAX_LINES;
  const lineStep = Number(
    (CARD_FONT_SIZE * (tokens.text.graphic.data.lineHeight ?? 1.3)).toFixed(4),
  );
  const height = card.baseHeight + numLines * lineStep;
  // The reserved full route is this card's one reported slot, in the
  // card's own bounds, even while only its traveled prefix paints.
  const reported = measureSlotForPaint({
    collector,
    slot: _withCardContainer({ slot, x, height, card, accent, shapes }),
  });
  return { x, height, textProps, hint, hasMeasured: reported !== undefined };
}

/**
 * The card's fit hint: its rounded outline, which strokes in the accent
 * (`Card`) and takes room only when it paints.
 */
function useRouteCardFit({
  hint,
  x,
  height,
  card,
  accent,
}: Readonly<RouteCardFitOptions>): TextFitHint {
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return {
    ...hint,
    container: _getCardContainer({ x, height, card, accent, shapes }),
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}

/**
 * A long authored summary wrapped onto a few lines inside a card. The card
 * is reserved from the full route and paints only the traveled prefix, so
 * it never resizes while the walk grows. The card values come from the
 * caller, which reads them on every render.
 */
export function RouteSummaryCard(props: Props): ReactNode {
  const { x, height, textProps, hint, hasMeasured } =
    useRouteSummaryText(props);
  const cardFit = useRouteCardFit({
    hint,
    x,
    height,
    card: props.card,
    accent: props.accent,
  });
  const fit: TextFitHint = { ...cardFit, skip: true };
  return (
    <Card
      x={x}
      y={SUMMARY_TOP}
      width={CARD_WIDTH}
      height={height}
      color={props.accent}
    >
      {hasMeasured ? <FitText {...textProps} fit={fit} /> : null}
    </Card>
  );
}
