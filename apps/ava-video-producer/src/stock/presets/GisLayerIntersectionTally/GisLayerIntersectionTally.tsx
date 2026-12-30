import { getHomesFromInput } from "./getHomesFromInput";
import { HomeRows } from "./HomeRows";
import { HomesOnMap } from "./HomesOnMap";
import { HomeTotals } from "./HomeTotals";
import { LayerHeadings } from "./LayerHeadings";
import { LayerMap } from "./LayerMap";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

/** Inputs for GisLayerIntersectionTally. */
type Props = GraphicProps & { input: Input };

/**
 * Two outlines slide onto each other, one rule picks an area, and the homes
 * in it are ringed and counted. The homes and their numbers never move.
 */
export function GisLayerIntersectionTally({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const homes = getHomesFromInput(input);
  return (
    <g>
      <LayerHeadings {...{ input }} />
      <LayerMap {...{ input, frame, accent }} />
      <HomesOnMap {...{ homes, frame, accent }} layers={input.layers} />
      <HomeRows
        {...{ homes, frame, accent }}
        unit={{ text: input.copy[input.measure], field: input.measure }}
      />
      <HomeTotals {...{ homes, frame, input }} />
    </g>
  );
}
