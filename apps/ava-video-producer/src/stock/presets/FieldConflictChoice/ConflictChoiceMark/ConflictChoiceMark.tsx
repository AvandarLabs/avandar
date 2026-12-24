import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARD,
  getChosenPlaceFromLane,
  type ConflictLane,
} from "../getConflictCandidateStateFromField";
import { MAX_MARK_STROKE } from "./ConflictChoiceMark.constants";
import { ReviewBracket } from "./ReviewBracket";
import type { ReactNode } from "react";

type Props = { lane: ConflictLane; accent: string };

/**
 * Marks a row's decision from its cue on: a rail or a bracket that stays on
 * the chosen card, or a neutral brace between two values that are still open.
 */
export function ConflictChoiceMark({
  lane,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { field, input, y, decided } = lane;
  const place = getChosenPlaceFromLane(lane);
  if (decided === 0) {
    return undefined;
  }
  if (!place) {
    return <ReviewBracket fieldId={field.id} y={y} opacity={decided} />;
  }
  const { x, top } = place;
  const line = {
    profile: tokens.sketch.shape,
    stroke: accent,
    opacity: decided,
  };
  return input.decisionStyle === "sliding-rail" ? (
    <g data-choice-rail={field.id}>
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: `M${x} ${top - 5}H${x + CARD.width}` }}
        strokeWidth={Math.min(
          scales.stroke(tokens.stroke.emphasis),
          MAX_MARK_STROKE,
        )}
      />
    </g>
  ) : (
    <g data-choice-bracket={field.id}>
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: `M${x + 2} ${top - 5}h-8v76h8` }}
        strokeWidth={Math.min(
          scales.stroke(tokens.stroke.hairline),
          MAX_MARK_STROKE,
        )}
      />
    </g>
  );
}
