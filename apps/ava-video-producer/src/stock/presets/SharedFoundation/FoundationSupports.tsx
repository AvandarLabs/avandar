import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, CARD_LIFT, getCardX, SLAB } from "./foundationGeometry";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  accent: string;
  input: Input;
  progress: number;
};

/** The lower edge of both cards once they are up. */
const CARD_BOTTOM = CARD.y - CARD_LIFT + CARD.height;

/** One support per card grows out of the base until it carries that card. */
export function FoundationSupports({
  id,
  accent,
  input,
  progress,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (progress === 0) {
    return undefined;
  }
  const length = (SLAB.y - CARD_BOTTOM) * progress;
  const top = SLAB.y - length;
  return input.approaches.map((approach, index) => {
    const x = getCardX(index) + CARD.width / 2;
    const clipId = `${id}-foundation-support-${index}`;
    // The line keeps its full shape and only its visible part grows, so a
    // hand-drawn one does not wobble on its way.
    return (
      <g key={approach.id} data-foundation-support={approach.id}>
        <clipPath id={clipId}>
          <rect x={x - 90} y={top} width={180} height={length} />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          <SteadyShape
            shape={{ kind: "line", x1: x, y1: SLAB.y, x2: x, y2: CARD_BOTTOM }}
            profile={tokens.sketch.shape}
            stroke={index ? tokens.color.positive : accent}
            strokeWidth={scales.stroke(tokens.stroke.emphasis)}
          />
        </g>
      </g>
    );
  });
}
