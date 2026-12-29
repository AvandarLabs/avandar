import { BuildingRow } from "./BuildingRow";
import { getPlotsFromInput } from "./getPlotsFromInput";
import { PlotMap } from "./PlotMap";
import { PlotTable } from "./PlotTable";
import { SETBACK_CUES } from "./setbackCues.constants";
import { SetbackHatch } from "./SetbackHatch";
import { SetbackHeadings } from "./SetbackHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

/** Inputs for ParcelSetbackInset. */
type Props = GraphicProps & { input: Input };

/**
 * The same distance is taken from every side of each plot. What is left has to
 * hold the building, or there is nothing left.
 */
export function ParcelSetbackInset({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const plots = getPlotsFromInput(input);
  const hatchId = `${id}-hatch`;
  const isHatched = input.setback > 0 && frame > SETBACK_CUES.insetStarts;
  return (
    <g>
      {isHatched ? <SetbackHatch {...{ hatchId, accent }} /> : undefined}
      <SetbackHeadings
        {...{ input, accent }}
        hatchId={isHatched ? hatchId : undefined}
      />
      <PlotMap {...{ input, plots, frame, accent, hatchId }} />
      <PlotTable {...{ input, plots, frame, accent }} />
      <BuildingRow
        {...{ frame, accent }}
        structure={input.structure}
        hasSizes={input.showDimensions}
      />
    </g>
  );
}
