import { Card } from "../../../graphics-common/Card";
import { FitText } from "../../../primitives/FitText/FitText";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getStrokeInsetFromPaint } from "../../../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

const SUMMARY_TOP = 44;
const CARD_WIDTH = 376;
const CARD_FONT_SIZE = 12;
const CARD_MAX_LINES = 4;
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

function useRouteSummaryText({
  label,
  right,
  card,
}: Omit<Props, "accent">): MeasuredCard {
  const tokens = GraphicThemeHooks.useGraphicTokens();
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
  const hint = { slotId: "header.route", fieldPath: ["route"] } as const;
  const slot = getWrappedSlotFromHint({
    ...textProps,
    item: "node-traversal",
    tokenPath: "text.graphic.data",
    role: tokens.text.graphic.data,
    normalizeWhitespace: false,
    breakLongWords: false,
    hint,
  });
  const provisional = getTextFitInsideOwnBounds(slot);
  const measured = provisional.ok
    ? provisional.value
    : measureSlotForPaint({ collector, slot });
  const numLines = measured
    ? getTextLinesFromLayout(measured).length
    : CARD_MAX_LINES;
  const lineStep = Number(
    (CARD_FONT_SIZE * (tokens.text.graphic.data.lineHeight ?? 1.3)).toFixed(4),
  );
  const height = card.baseHeight + numLines * lineStep;
  return { x, height, textProps, hint, hasMeasured: measured !== undefined };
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
    container: {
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
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}

/**
 * A long authored summary wrapped onto a few lines inside a card. The card
 * values come from the caller, which reads them on every render.
 */
export function RouteSummaryCard({
  label,
  accent,
  right,
  card,
}: Props): ReactNode {
  const { x, height, textProps, hint, hasMeasured } = useRouteSummaryText({
    label,
    right,
    card,
  });
  const fit = useRouteCardFit({ hint, x, height, card, accent });
  return (
    <Card
      x={x}
      y={SUMMARY_TOP}
      width={CARD_WIDTH}
      height={height}
      color={accent}
    >
      {hasMeasured ? <FitText {...textProps} fit={fit} /> : null}
    </Card>
  );
}
