import { Motion } from "../../../motion";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARD,
  type ConflictCandidateState,
} from "./getConflictCandidateStateFromField";
import type { ReactNode } from "react";

type Props = {
  sourceId: string;
  fieldId: string;
  state: ConflictCandidateState;
  /** Whether the card has reached the result's place. */
  isResult: boolean;
  accent: string;
  /** How far the accent has come in over the quiet border. */
  accentOpacity: number;
  radius: number;
};

/**
 * The card behind one source's value. Both cards of a row look the same until
 * the chosen one takes the accent. The other card then steps back, and the
 * words on it keep their strength.
 */
export function ConflictCandidateSurface({
  sourceId,
  fieldId,
  state,
  isResult,
  accent,
  accentOpacity,
  radius,
}: Readonly<Props>): ReactNode {
  const { color, alpha } = GraphicThemeHooks.useGraphicTokens();
  const box = { x: state.x, y: state.top, ...CARD, rx: radius };
  return (
    <>
      <SteadyRect
        data-candidate-source={sourceId}
        data-field={fieldId}
        data-result-field={isResult ? fieldId : undefined}
        data-result-value={isResult ? state.value : undefined}
        {...box}
        fill={color.surface}
        stroke={color.line}
        opacity={Motion.mix({
          t: state.passedOver,
          from: 1,
          to: alpha.dimmed,
        })}
      />
      {accentOpacity > 0 ? (
        <SteadyRect
          {...box}
          fill="none"
          stroke={accent}
          opacity={accentOpacity}
        />
      ) : undefined}
    </>
  );
}
