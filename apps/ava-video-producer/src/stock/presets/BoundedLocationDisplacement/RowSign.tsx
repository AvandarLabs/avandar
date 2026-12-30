import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { MAP_FRAME, ROWS } from "./displacementPlaces.constants";
import { GivenSign } from "./GivenSign";
import { PlaceSign } from "./PlaceSign";
import type { DisplacementCues } from "./getDisplacementCues";
import type { DisplacementMap } from "./getMapPoint";
import type { ReactNode } from "react";

type Props = {
  map: DisplacementMap;
  id: string;
  /** The baseline of its row. */
  y: number;
  cues: DisplacementCues;
  frame: number;
  accent: string;
};

/** The sign of a location in a list, as it looks on the map above. */
export function RowSign({
  map,
  id,
  y,
  cues,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const isLocal = map === "local";
  const left = isLocal ? MAP_FRAME.localX : MAP_FRAME.displayX;
  const sign = { x: left + ROWS.signX, y: y - 4, accent };
  return (
    <>
      <PlaceSign {...sign} state="open" />
      {isLocal ? (
        <CueFadeIn
          frame={frame}
          cue={cues.settled}
          last={cues.settledWhole}
          step="reveal"
        >
          <PlaceSign {...sign} state="moved" />
        </CueFadeIn>
      ) : undefined}
      <GivenSign {...{ ...sign, frame, cues }} data-row-given={id} />
    </>
  );
}
