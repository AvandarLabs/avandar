import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { DISPLACEMENT_CUES } from "./displacementCues.constants";
import { PlaceNumber } from "./PlaceNumber";
import { SourceDot } from "./SourceDot";
import type { LocalPlace } from "./getLocalPlaces";
import type { ReactNode } from "react";

type Props = {
  place: LocalPlace;
  index: number;
  number: Readonly<{ x: number; y: number }>;
  showOriginal: boolean;
  frame: number;
  accent: string;
};

/**
 * A true place with its number. Where true places are not shown, the number
 * comes with the line that leads to the moved one.
 */
export function LocalSource({
  place: { id, from, cues },
  index,
  number,
  showOriginal,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { places, placesWhole } = DISPLACEMENT_CUES;
  return (
    <CueFadeIn
      frame={frame}
      cue={showOriginal ? places : cues.line}
      last={showOriginal ? placesWhole : cues.settled}
      step="reveal"
    >
      {showOriginal ? <SourceDot {...{ ...from, id, accent }} /> : undefined}
      <PlaceNumber
        {...{ ...number, index }}
        slotId={`locations.${index}.localIndex`}
      />
    </CueFadeIn>
  );
}
