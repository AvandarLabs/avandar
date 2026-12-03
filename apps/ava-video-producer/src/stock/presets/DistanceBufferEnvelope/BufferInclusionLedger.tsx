import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { BufferClassificationToken } from "./BufferClassificationToken/BufferClassificationToken";
import { useBufferTextSlots } from "./BufferTextSlotsContext";
import { getBufferIncludedLocations } from "./getBufferIncludedLocations";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * The result rail contains qualifying source identities once in source order.
 */
export function BufferInclusionLedger({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useBufferTextSlots();
  const included = getBufferIncludedLocations(input);
  return (
    <g>
      {included.map(({ location, index }, ledgerIndex) => {
        return (
          <g key={location.id}>
            <BufferClassificationToken
              input={input}
              location={location}
              index={index}
              ledgerIndex={ledgerIndex}
              frame={frame}
              accent={accent}
            />
            {frame >= 129 + index * 2 ? (
              <GeospatialLabels
                slots={slots}
                ids={[`locations.${index}.result`]}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
