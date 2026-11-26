import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import { GlobeContext } from "./GlobeContext";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Inputs for ObservationContext. */
type Props = { input: Input };

const CONTEXT_SLOT_IDS = [
  "metric.label",
  "metric.unit",
  "metric.periodLabel",
  "copy.map",
] as const;

/**
 * Pinned continental geometry provides context without locating the detached
 * tile.
 */
export function ObservationContext({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {CONTEXT_SLOT_IDS.map((slotId) => {
        return <ObservationCheckedLabel key={slotId} slotId={slotId} />;
      })}
      {input.context === "globe-and-schematic-tile" ? (
        <GlobeContext />
      ) : undefined}
    </g>
  );
}
