import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getCueOpacity } from "../../primitives/getCueOpacity";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useBorderedBox } from "../../primitives/useBorderedBox";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARD_HEIGHT,
  DECK,
  REASON_ASCENT,
  REASON_FONT_SIZE,
  REASON_INSET,
} from "./argumentLayout.constants";
import {
  MAX_REASON_STEP,
  REASONS_CUE,
  REASONS_READ_BY,
} from "./argumentSchedule";
import { SupportPost } from "./SupportPost";
import { useSizedLabel, type SizedLabel } from "./useSizedLabel";
import type { Input } from "./ArgumentBridge.schema";
import type { ArgumentLayout } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Card = { x: number; y: number; width: number; height: number; rx: number };

type Props = {
  frame: number;
  id: string;
  accent: string;
  premise: Input["premises"][number];
  index: number;
  numPremises: number;
  layout: ArgumentLayout;
  hasPost: boolean;
};

/** Frames between neighbouring reasons arriving. */
const ARRIVAL_STAGGER_FRAMES = 6;

/** Measures a reason in its card, whose corners a theme may round. */
function useReason({
  text,
  index,
  card,
  border,
}: Readonly<{
  text: string;
  index: number;
  card: Card;
  border: number;
}>): SizedLabel {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x: left, y: top, width, height, rx: radius } = card;
  return useSizedLabel({
    text,
    x: left + width / 2,
    y: top + REASON_ASCENT,
    width: width - 2 * REASON_INSET,
    maxHeight: height - REASON_ASCENT + REASON_FONT_SIZE,
    fontSize: REASON_FONT_SIZE,
    // Joined emoji are measured far wider than letters.
    maxLines: 6,
    anchor: "middle",
    fit: {
      slotId: `premises.${index}.text`,
      fieldPath: ["premises", index, "text"],
      // The border grows inward from half a unit outside the card.
      container: { left, top, width, height, radius, stroke: border - 0.5 },
      unsupportedGeometry: sketch.box.roughness ? "rough-shape" : undefined,
    },
  });
}

/** How much of a reason shows. All show at once at a stagger of 0. */
function useArrivalOpacity({
  frame,
  index,
}: Readonly<Pick<Props, "frame" | "index">>): number {
  const { reveal, scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const step = scaleStagger(ARRIVAL_STAGGER_FRAMES);
  // A tempo of 0 leaves no number to space them by.
  const spacing = Number.isNaN(step) ? 0 : Math.min(MAX_REASON_STEP, step);
  return getCueOpacity({
    frame,
    cue: REASONS_CUE + index * spacing,
    fullBy: REASONS_READ_BY,
    step: reveal,
  });
}

/** The card of one reason. All cards are equal and fill the deck. */
function useCard({
  index,
  numPremises,
  layout,
}: Readonly<Pick<Props, "index" | "numPremises" | "layout">>): Card {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const width =
    (DECK.right - DECK.left - DECK.gap * (numPremises - 1)) / numPremises;
  return {
    x: DECK.left + index * (width + DECK.gap),
    y: layout.cardTop,
    width,
    height: CARD_HEIGHT,
    rx: scales.corner(corner.cell),
  };
}

/** One reason on its card, and the post that carries it up to the rail. */
export function PremiseCard({
  frame,
  id,
  accent,
  premise,
  index,
  numPremises,
  layout,
  hasPost,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const card = useCard({ index, numPremises, layout });
  const box = useBorderedBox(card);
  const center = card.x + card.width / 2;
  const { fitted, height, ascent } = useReason({
    text: premise.text,
    index,
    card,
    border: box.strokeWidth,
  });
  return (
    <g data-premise={premise.id}>
      <g opacity={useArrivalOpacity({ frame, index })}>
        <g data-premise-card={premise.id}>
          <SteadyRect {...box} fill={color.surface} stroke={color.line} />
        </g>
        <PaintedFitText
          fitted={fitted}
          position={{
            x: center,
            y: card.y + (card.height - height) / 2 + ascent,
          }}
        />
      </g>
      {hasPost ? (
        <SupportPost
          id={`${id}-post-${index}`}
          premiseId={premise.id}
          x={center}
          {...{ frame, accent, layout }}
        />
      ) : null}
    </g>
  );
}
