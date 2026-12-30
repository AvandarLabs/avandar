import { GlobeContext } from "./GlobeContext";
import { makeObservationLayoutFromInput } from "./makeObservationLayoutFromInput";
import { ObservationCoverage } from "./ObservationCoverage/ObservationCoverage";
import { ObservationHeader } from "./ObservationHeader";
import { ObservationSampler } from "./ObservationSampler/ObservationSampler";
import { ObservationHatchDefinition } from "./ObservationTile/ObservationHatchDefinition";
import { ObservationTile } from "./ObservationTile/ObservationTile";
import { ObservationVisits } from "./ObservationVisits/ObservationVisits";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A map with cells that nobody has read. Each visit adds the reading of one
 * place in a cell, and the cell stays as empty as it was.
 */
export function EnvironmentalObservationGaps({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const layout = makeObservationLayoutFromInput(input);
  const { contacts } = layout;
  const patternId = `${id}-missing-hatch`;
  return (
    <g>
      <ObservationHatchDefinition patternId={patternId} />
      <ObservationHeader input={input} />
      {input.context === "globe-and-schematic-tile" ? (
        <GlobeContext />
      ) : undefined}
      <ObservationTile {...{ frame, accent, input, layout, patternId }} />
      <ObservationCoverage {...{ input, frame, accent, patternId }} />
      <ObservationVisits {...{ input, frame, contacts }} />
      <ObservationSampler {...{ frame, contacts }} />
    </g>
  );
}
