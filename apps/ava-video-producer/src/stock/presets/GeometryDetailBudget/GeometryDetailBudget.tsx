import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { DetailLedger } from "./DetailLedger/DetailLedger";
import { DetailRecursion } from "./DetailRecursion";
import { DetailTextSlots } from "./DetailTextSlots";
import { useDetailTextSlots } from "./DetailTextSlotsContext";
import { DetailTrace } from "./DetailTrace";
import { TraceLegend } from "./TraceLegend";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Recursive detail reduction preserves source vertices and finite deviations.
 */
export function GeometryDetailBudget({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <DetailTextSlots input={input}>
      <g>
        <DetailHeadings />
        <DetailTrace input={input} frame={frame} accent={accent} />
        <DetailRecursion input={input} frame={frame} accent={accent} />
        <TraceLegend labels={input.labels} accent={accent} />
        <DetailLedger input={input} frame={frame} />
      </g>
    </DetailTextSlots>
  );
}

function DetailHeadings(): ReactNode {
  return (
    <GeospatialLabels
      slots={useDetailTextSlots()}
      ids={["copy.context", "copy.before", "copy.after"]}
    />
  );
}
