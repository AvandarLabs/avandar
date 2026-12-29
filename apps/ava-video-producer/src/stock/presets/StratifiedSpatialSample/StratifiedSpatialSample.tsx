import { useId } from "react";
import { getSitesFromInput } from "./getSitesFromInput";
import { SampleHeading } from "./SampleHeading";
import { SampleTotals } from "./SampleTotals";
import { SiteRows } from "./SiteRows";
import { SitesOnMap } from "./SitesOnMap";
import { StratumKey } from "./StratumKey";
import { StratumMap } from "./StratumMap";
import { StratumTextures } from "./StratumTextures";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

/** Inputs for StratifiedSpatialSample. */
type Props = GraphicProps & { input: Input };

/**
 * A map is divided into its strata. Then each stratum has a turn in which its
 * selected sites are ringed and measured against its own sites only. Sites
 * and their numbers never move.
 */
export function StratifiedSpatialSample({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const identity = useId();
  const { copy, strata, showUnselectedLabels } = input;
  const sites = getSitesFromInput(input);
  const shared = { sites, frame, accent, identity };
  return (
    <g>
      <StratumTextures {...{ identity, accent }} />
      <SampleHeading text={copy.context} />
      <StratumKey {...shared} strata={strata} />
      <StratumMap {...{ strata, frame, accent, identity }} />
      <SitesOnMap {...{ sites, strata, frame, accent }} />
      <SiteRows {...shared} areAllNamed={showUnselectedLabels} />
      <SampleTotals {...{ copy, sites, frame, accent }} />
    </g>
  );
}
