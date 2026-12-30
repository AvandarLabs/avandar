import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OBSERVATION_CUES } from "../observationCues.constants";
import { ObservationCell } from "./ObservationCell";
import { ObservationCellWords } from "./ObservationCellWords";
import { ObservationCloud } from "./ObservationCloud";
import { ObservationRing } from "./ObservationRing";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  input: Input;
  layout: ReturnType<typeof makeObservationLayoutFromInput>;
  patternId: string;
};

/** How far the map has opened. It stands still while it does. */
function useOpening(frame: number): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { open, opened } = OBSERVATION_CUES;
  return getSteadyProgress({
    frame,
    from: open - 0.25,
    to: Math.min(open + motion.hero, opened),
    easing: motion.travel.easing,
  });
}

/**
 * The map: cells with a reading or a hatch, the cloud that hides them at first
 * and a ring for each visit. A ring changes nothing about the cell under it.
 */
export function ObservationTile({
  frame,
  accent,
  input: { metric },
  layout: { cells, contacts },
  patternId,
}: Readonly<Props>): ReactNode {
  const opening = useOpening(frame);
  const { lift: cue, lifted: last } = OBSERVATION_CUES;
  return opening <= 0 ? undefined : (
    <g opacity={opening}>
      {cells.map((cell) => {
        return (
          <g key={cell.id} data-observation-cell={cell.id}>
            <ObservationCell {...{ cell, metric, accent, patternId }} />
          </g>
        );
      })}
      <CueFadeIn {...{ frame, cue, last }} step="reveal">
        <ObservationCellWords {...{ cells, metric }} />
      </CueFadeIn>
      <ObservationCloud frame={frame} />
      {contacts.map((contact) => {
        return frame < contact.frame ? undefined : (
          <ObservationRing key={contact.id} contact={contact} />
        );
      })}
    </g>
  );
}
