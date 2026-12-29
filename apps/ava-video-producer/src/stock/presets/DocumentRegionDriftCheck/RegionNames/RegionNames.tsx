import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SETTLED_CUE } from "../driftCues.constants";
import { getRegionFromInput } from "../getRegionFromInput";
import { SetupFadeIn } from "../SetupFadeIn";
import { RegionLeader } from "./RegionLeader";
import { RegionName } from "./RegionName";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

/**
 * One name for the region of both pages. A region too small to be found takes
 * a line from its edge to a name of its own under each page.
 */
export function RegionNames({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { isTiny } = getRegionFromInput(input);
  return (
    <>
      <SetupFadeIn frame={frame}>
        <RegionName input={input} side="saved" />
        {isTiny ? <RegionLeader input={input} side="saved" /> : undefined}
      </SetupFadeIn>
      {isTiny ? (
        <CueFadeIn frame={frame} {...SETTLED_CUE}>
          <RegionName input={input} side="current" />
          <RegionLeader input={input} side="current" />
        </CueFadeIn>
      ) : undefined}
    </>
  );
}
