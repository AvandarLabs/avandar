import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { HABITAT_CUES } from "../habitatCues.constants";
import { StripLabels } from "./StripLabels";
import { TravelerLabel } from "./TravelerLabel";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; type: HabitatType };

/** The columns beside the road: next to the deck, and under it. */
const SIDES = {
  left: { deckX: 264, belowX: 264 },
  right: { deckX: 534, belowX: 522 },
};
const CROSSING = { y: 184, width: 164, bottom: 228 };

/**
 * The words of the strip. Its name and its size stand where it starts, so the
 * crossing and the traveler are named on the other side of the road.
 */
export function CorridorLabels({
  frame,
  input,
  type,
}: Readonly<Props>): ReactNode {
  const { copy, corridor, patches, showIllustrativeTraversal } = input;
  const isFromLeft = corridor.fromPatchId === patches[0].id;
  const end = isFromLeft ? SIDES.right : SIDES.left;
  const { decided, rise, travel } = HABITAT_CUES;
  return (
    <>
      {frame < decided ? undefined : (
        <StripLabels {...{ input, type }} isAtLeft={isFromLeft} />
      )}
      {frame < rise ? undefined : (
        <LowLabel
          {...CROSSING}
          x={end.deckX}
          text={copy.crossing}
          type={type.label}
          fit={{ slotId: "copy.crossing", fieldPath: ["copy", "crossing"] }}
        />
      )}
      {showIllustrativeTraversal && frame >= travel ? (
        <TravelerLabel text={copy.traversal} type={type.label} x={end.belowX} />
      ) : undefined}
    </>
  );
}
