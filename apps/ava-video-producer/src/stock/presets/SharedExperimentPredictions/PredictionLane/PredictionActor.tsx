import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  id: string;
  isWalking: boolean;
  /** The pole of the flag they hold. */
  flagX: number;
  y: number;
};

const { behind, hand, size } = EXPERIMENT_PLACES.learner;

/** A learner with one hand on the pole of their flag. */
export function PredictionActor({
  accent,
  id,
  isWalking,
  flagX,
  y,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g
      data-experiment-learner={id}
      transform={`translate(${flagX - behind} ${y})`}
    >
      <PersonGlyph
        {...{ x: 0, y: 0, size, color: accent }}
        posture={isWalking ? "walking" : "standing"}
        omittedArms="right"
      />
      <g data-prediction-hand={id}>
        <SteadyShape
          shape={{ kind: "path", d: `M0 0 L${behind} ${hand}` }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={useCappedStroke("default")}
        />
      </g>
    </g>
  );
}
