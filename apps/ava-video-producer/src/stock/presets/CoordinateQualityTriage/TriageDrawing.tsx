import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { CoordinateRows } from "./CoordinateRows";
import { TriagePlane } from "./TriagePlane";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import { TriageTokens } from "./TriageTokens/TriageTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = Omit<GraphicProps, "id"> & { input: Input };

/** Renders the coordinate triage plane, rows, and token overlays. */
export function TriageDrawing({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useTriageTextSlots();
  return (
    <g>
      <GeospatialLabels
        slots={slots}
        ids={["copy.context", "copy.before", "copy.after"]}
      />
      <TriagePlane input={input} frame={frame} />
      <CoordinateRows input={input} frame={frame} />
      <TriageTokens input={input} frame={frame} accent={accent} />
    </g>
  );
}
