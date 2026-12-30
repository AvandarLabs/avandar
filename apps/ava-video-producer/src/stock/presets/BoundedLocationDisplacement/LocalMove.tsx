import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { GivenSign } from "./GivenSign";
import { PlaceSign } from "./PlaceSign";
import type { LocalPlace } from "./getLocalPlaces";
import type { ReactNode } from "react";

type Props = { place: LocalPlace; frame: number; accent: string };

/** A moved place on the local map: a ring first, full once it is given out. */
export function LocalMove({
  place: { id, to, radius, cues },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CueFadeIn
        frame={frame}
        cue={cues.settled}
        last={cues.settledWhole}
        step="reveal"
      >
        <PlaceSign
          {...{ ...to, radius, accent }}
          state="moved"
          data-local-moved={id}
        />
      </CueFadeIn>
      <GivenSign {...{ ...to, radius, accent, frame, cues }} />
    </g>
  );
}
