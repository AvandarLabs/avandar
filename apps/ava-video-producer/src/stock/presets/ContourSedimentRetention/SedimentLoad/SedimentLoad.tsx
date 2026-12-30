import { getHillYFromX } from "../sedimentScene/getHillYFromX";
import { LANE_RISE } from "../sedimentScene/getSedimentLaneFromPaint";
import { SedimentRibbon } from "./SedimentRibbon";
import type { Input } from "../ContourSedimentRetention.schema";
import type { LoadPose } from "../sedimentScene/getLoadFromProgress";
import type { SedimentLane } from "../sedimentScene/getSedimentLaneFromPaint";
import type { ReactNode } from "react";

type Props = { input: Input; load: LoadPose; lane: SedimentLane };

/**
 * The incoming load as one ribbon, or its two parts once the treatment has
 * parted them. A part of zero mass draws nothing at all.
 */
export function SedimentLoad({
  input: { sediment },
  load: { whole, retained, exported },
  lane,
}: Readonly<Props>): ReactNode {
  // The deposit never climbs: it stays on the slope under the lane's rise.
  const hillPaint = getHillYFromX(LANE_RISE.from) - lane(LANE_RISE.from);
  const slope: SedimentLane = (x) => {
    return getHillYFromX(x) - hillPaint;
  };
  return (
    <>
      {whole ? (
        <SedimentRibbon
          part="incoming"
          quantity={sediment.mobilizedKg}
          band={whole}
          lane={lane}
        />
      ) : undefined}
      {retained ? (
        <SedimentRibbon
          part="retained"
          quantity={sediment.retainedKg}
          band={retained}
          lane={slope}
        />
      ) : undefined}
      {exported ? (
        <SedimentRibbon
          part="exported"
          quantity={sediment.mobilizedKg - sediment.retainedKg}
          band={exported}
          lane={lane}
        />
      ) : undefined}
    </>
  );
}
