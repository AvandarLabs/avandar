import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useBorderedBox } from "../../../primitives/useBorderedBox";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONTACT_CUE,
  DEPARTURE_CUE,
  DESTINATION_CUE,
  RESOLVED_BY,
} from "../detourSchedule";
import { ExceptionOutcome } from "./ExceptionOutcome";
import type { DetourLayout } from "../useDetourLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  outcome: string;
  card: DetourLayout["card"];
};

/** The exceptional outcome's card, in focus once the case has reached it. */
export function ExceptionCard({
  frame,
  accent,
  outcome,
  card,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const box = useBorderedBox({ ...card, rx: scales.corner(corner.card) });
  const focus = getCueOpacity({
    frame,
    cue: CONTACT_CUE,
    fullBy: RESOLVED_BY,
    step: reveal,
  });
  return (
    <g
      data-exception-card="true"
      opacity={getCueOpacity({
        frame,
        cue: DESTINATION_CUE,
        fullBy: DEPARTURE_CUE - 1,
        step: reveal,
      })}
    >
      <SteadyRect {...box} fill={color.surface} stroke={color.line} />
      {focus > 0 ? (
        <g data-destination-focus="true">
          <SteadyRect {...box} fill="none" stroke={accent} opacity={focus} />
        </g>
      ) : null}
      <ExceptionOutcome text={outcome} card={card} border={box.strokeWidth} />
    </g>
  );
}
