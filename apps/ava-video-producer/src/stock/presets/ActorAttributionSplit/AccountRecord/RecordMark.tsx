import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENTRY_CUES } from "../attributionCues.constants";
import { getEntryAccount, getMarkPlace } from "../attributionPlaceHelpers";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  event: Input["events"][number];
  index: number;
  color: string;
};

const MARK_RADIUS = 5;

/** The mark an entry sends from its stamp, which then stays in its row. */
export function RecordMark({
  frame,
  input,
  event,
  index,
  color,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { leave, land } = ENTRY_CUES[index];
  if (frame < leave) {
    return null;
  }
  const { x, y } = getMarkPlace({
    personIndex: getEntryAccount({ input, event }).personIndex,
    phase: event.phase,
    row: index,
    progress: getSteadyProgress({
      frame,
      from: leave,
      to: land,
      easing: getLandingEasingFromCurve(motion.travel.easing),
    }),
  });
  return (
    <circle
      data-record-mark={event.id}
      cx={x}
      cy={y}
      r={MARK_RADIUS}
      fill={color}
    />
  );
}
