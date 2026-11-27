import { propEq, propIsInArray } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StratifiedCheckedLabel } from "../StratifiedCheckedLabel";
import { StratumBoundary } from "../StratumBoundary/StratumBoundary";
import { StratumKey } from "./StratumKey";
import type { Input } from "../StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  stratum: Input["strata"][number];
  index: number;
  frame: number;
  accent: string;
};

/** The stratum's eligible sites, and those of them selected. */
function _getStratumSites({
  input,
  stratumId,
}: Readonly<{ input: Input; stratumId: string }>): {
  eligible: Input["sites"];
  selected: Input["sites"];
} {
  const eligible = input.sites.filter(propEq("stratumId", stratumId));
  return {
    eligible,
    selected: eligible.filter(propIsInArray("id", input.selectedSiteIds)),
  };
}

/**
 * Boundary and keyed label identify the selected fraction of an eligible frame.
 */
export function StratumRegion({
  input,
  stratum,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { eligible, selected } = _getStratumSites({
    input,
    stratumId: stratum.id,
  });
  const color = [
    accent,
    tokens.color.accentAlt,
    tokens.color.highlight,
    tokens.color.positive,
  ][index];
  return (
    <g
      data-stratum={stratum.id}
      data-selected={selected.length}
      data-eligible={eligible.length}
    >
      <StratumBoundary
        stratum={stratum}
        index={index}
        frame={frame}
        color={color}
      />
      <StratumKey index={index} color={color} />
      <g>
        <StratifiedCheckedLabel slotId={`strata.${index}.label`} />
        <StratifiedCheckedLabel slotId={`strata.${index}.fraction`} />
      </g>
    </g>
  );
}
