import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { BufferClassificationToken } from "./BufferClassificationToken/BufferClassificationToken";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * The result rail contains qualifying source identities once in source order.
 */
export function BufferInclusionLedger(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const included = input.locations
    .map((location, index) => {
      return { location, index };
    })
    .filter(({ location }) => {
      return (
        Math.hypot(location.x - input.origin.x, location.y - input.origin.y) <=
        input.radiusUnits
      );
    });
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
              <LabelSlots
                fits={[
                  {
                    slotId: `locations.${index}.result`,
                    fieldPath: ["locations", index, "label"],
                  },
                ]}
                labels={[
                  [location.label, 720, 282 + ledgerIndex * 48, 200, 12, 3],
                ]}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
