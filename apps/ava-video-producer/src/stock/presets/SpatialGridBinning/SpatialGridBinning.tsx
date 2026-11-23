import { BinnedPointIdentity } from "./BinnedPointIdentity";
import { GridCells } from "./GridCells/GridCells";
import { GridHeadings } from "./GridHeadings";
import { GridTextSlots } from "./GridTextSlots";
import { GridTokens } from "./GridTokens/GridTokens";
import { GridTotal } from "./GridTotal";
import { ZeroCountLegend } from "./ZeroCountLegend";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Exact point-to-cell counting with a source identity legend. */
export function SpatialGridBinning({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <GridTextSlots input={input} frame={frame}>
      <g>
        <GridHeadings />
        <ZeroCountLegend label={input.labels.zero} />
        <GridCells input={input} frame={frame} accent={accent} />
        <GridTokens input={input} frame={frame} accent={accent} />
        <GridTotal count={input.points.length} />
        {input.points.map((point, index) => {
          return (
            <BinnedPointIdentity key={point.id} point={point} index={index} />
          );
        })}
      </g>
    </GridTextSlots>
  );
}
