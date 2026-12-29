import { AreaKey } from "./AreaKey";
import { CatchmentHeadings } from "./CatchmentHeadings";
import { CatchmentMap } from "./CatchmentMap";
import { CatchmentTotals } from "./CatchmentTotals";
import { getHomesFromInput } from "./getHomesFromInput";
import { HomeRows } from "./HomeRows";
import { HomesOnMap } from "./HomesOnMap";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

/** Inputs for CatchmentUnionGaps. */
type Props = GraphicProps & { input: Input };

/**
 * Areas come one by one, answer together on a home that lies in more than one
 * of them, and become one common area. Homes inside it count once each, and
 * homes outside are the gaps. Nothing on the map ever moves.
 */
export function CatchmentUnionGaps({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const homes = getHomesFromInput(input);
  const isHatched = input.gapEmphasis === "hatch";
  return (
    <g>
      <CatchmentHeadings copy={input.copy} />
      <AreaKey {...{ accent }} catchments={input.catchments} />
      <CatchmentMap {...{ input, frame, accent, homes }} />
      <HomesOnMap
        {...{ homes, frame, accent, isHatched }}
        catchments={input.catchments}
      />
      <HomeRows {...{ homes, frame, accent, isHatched }} />
      <CatchmentTotals {...{ homes, frame, accent, input }} />
    </g>
  );
}
