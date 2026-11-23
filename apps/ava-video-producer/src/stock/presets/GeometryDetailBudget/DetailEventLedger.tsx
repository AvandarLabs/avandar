import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { useDetailTextSlots } from "./DetailTextSlotsContext";
import { makeDetailSimplificationFromInput } from "./makeDetailSimplificationFromInput";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/**
 * Depth-first segment, farthest-index, deviation and tolerance event values.
 */
export function DetailEventLedger({ input }: Readonly<Props>): ReactNode {
  const slots = useDetailTextSlots();
  const { events } = makeDetailSimplificationFromInput(input);
  return (
    <g>
      {events.map((event, index) => {
        return (
          <GeospatialLabels
            key={`${event.start}:${event.end}`}
            slots={slots}
            ids={[`events.${index}`]}
          />
        );
      })}
    </g>
  );
}
