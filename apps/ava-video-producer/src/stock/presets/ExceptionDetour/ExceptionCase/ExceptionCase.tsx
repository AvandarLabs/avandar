import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JUNCTION } from "../detourPath";
import {
  CASE_CUE,
  CONTACT_CUE,
  DEPARTURE_AFTER,
  OPENED_BY,
  RESOLVED_BY,
  ROUTE_DIMMED_BY,
} from "../detourSchedule";
import { CASE_RADIUS } from "../detourStage.constants";
import { getCueOpacity } from "../getCueOpacity";
import { PlacedText } from "../PlacedText";
import { getCenterInColumn, type DetourLayout } from "../useDetourLayout";
import { CaseLeader } from "./CaseLeader";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  caseLabel: string;
  layout: DetourLayout;
  /** Where the case is in this frame. */
  position: Readonly<{ x: number; y: number }>;
};

/** The room of the name at the gate, from the canvas edge to the post. */
const TAG_COLUMN = { left: 32, right: JUNCTION.x - 14 };

/** The gate's name, over or under the case as far as its column allows. */
function _getTagAtGate({
  gateTag,
  center,
}: Readonly<{ gateTag: DetourLayout["gateTag"]; center: number }>): {
  x: number;
  left: number;
  right: number;
} {
  const { width } = gateTag;
  const x = getCenterInColumn({ ...TAG_COLUMN, center, width });
  return { x, left: x - width / 2, right: x + width / 2 };
}

/**
 * The one named case. Its name goes with it to the gate and waits there on a
 * leader. When the case meets the card, the name moves over to the card: one
 * fades as the other appears, so there is never a second one.
 */
export function ExceptionCase({
  frame,
  accent,
  caseLabel,
  layout: { cardTag, gateTag, side },
  position,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const getOpacity = (step: { cue: number; fullBy: number }): number => {
    return getCueOpacity({ ...step, frame, step: reveal });
  };
  const arrived = getOpacity({ cue: CONTACT_CUE, fullBy: RESOLVED_BY });
  // The leader stays at the gate and withdraws as the case departs.
  const leaderX = Math.min(position.x, JUNCTION.x);
  const { x: tagX, ...tag } = _getTagAtGate({ gateTag, center: leaderX });
  return (
    <g
      opacity={getOpacity({ cue: CASE_CUE, fullBy: OPENED_BY })}
      aria-label={caseLabel}
    >
      <CaseLeader
        from={{ x: leaderX, y: JUNCTION.y }}
        tag={{ ...tag, edge: side < 0 ? gateTag.top : gateTag.bottom }}
        opacity={
          1 - getOpacity({ cue: DEPARTURE_AFTER + 1, fullBy: ROUTE_DIMMED_BY })
        }
      />
      <circle
        data-moving-case="true"
        cx={position.x}
        cy={position.y}
        r={CASE_RADIUS}
        fill={accent}
      />
      <g data-case-name="gate">
        <PlacedText label={{ ...gateTag, x: tagX }} opacity={1 - arrived} />
      </g>
      <g data-case-name="card">
        <PlacedText label={cardTag} opacity={arrived} />
      </g>
    </g>
  );
}
