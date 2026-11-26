import { SceneLabel } from "../SceneLabel";
import type { ReactNode } from "react";

const TERM_SLOTS = [
  { labelId: "copy.mobilized", valueId: "sediment.mobilizedValue" },
  { labelId: "copy.retained", valueId: "sediment.retainedValue" },
  { labelId: "copy.exported", valueId: "sediment.exportedValue" },
] as const;

/** Renders the mobilized, retained, and exported label/value pairs. */
export function SedimentQuantityTerms(): ReactNode {
  return (
    <>
      {TERM_SLOTS.map(({ labelId, valueId }, index) => {
        return (
          <g key={index}>
            <SceneLabel slotId={labelId} />
            <SceneLabel slotId={valueId} />
          </g>
        );
      })}
    </>
  );
}
