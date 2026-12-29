import { DistrictRows } from "./DistrictRows";
import { getAssignmentsFromLocations } from "./getAssignmentsFromLocations";
import { MapHeadings } from "./MapHeadings";
import { RadiusKey } from "./RadiusKey";
import { RecordCounts } from "./RecordCounts";
import { RecordRows } from "./RecordRows";
import { UncertaintyMap } from "./UncertaintyMap";
import { useCircleProgress } from "./useCircleProgress";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";
import { propGte, propEq } from "@avandar/utils";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

/**
 * A point that lies in one district while the circle it may lie in reaches
 * another. Answers follow the whole circles and come after they have grown.
 */
export function LocationUncertaintyBoundary({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { copy, districts, focusedLocationId } = input;
  const progress = useCircleProgress(frame);
  const assignments = getAssignmentsFromLocations(input);
  const definite = assignments.filter(propGte("district", 0)).length;
  const focusIndex = assignments.findIndex(propEq("id", focusedLocationId));
  const focus = assignments[focusIndex];
  const total = assignments.length;
  return (
    <g data-definite={definite} data-unresolved={total - definite}>
      <MapHeadings {...{ copy, frame, accent }} />
      <RadiusKey
        {...{ frame, progress, accent }}
        location={focus}
        index={focusIndex}
      />
      <UncertaintyMap {...{ input, progress, accent }} />
      <DistrictRows
        {...{ districts, frame, accent }}
        possible={focus.possible}
      />
      <RecordRows {...{ assignments, focusedLocationId, frame, accent }} />
      <RecordCounts {...{ copy, frame }} counts={{ definite, total }} />
    </g>
  );
}
