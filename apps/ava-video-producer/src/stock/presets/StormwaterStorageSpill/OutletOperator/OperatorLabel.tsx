import { LabelStack } from "../StormwaterLabel/LabelStack";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { StormwaterType } from "../StormwaterLabel/useStormwaterType";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; type: StormwaterType };

const { operatorLabel } = STORMWATER_PLACES;

/** Who sets the outlets and what they do, behind the person. */
export function OperatorLabel({
  input: { decision, overflowSide: side },
  type,
}: Readonly<Props>): ReactNode {
  return (
    <LabelStack
      {...operatorLabel}
      x={getSidedX({ x: operatorLabel.x, side })}
      anchor={side === "left" ? "start" : "end"}
      labels={(["actorLabel", "actionLabel"] as const).map((field) => {
        return {
          text: decision[field],
          fontSize: type.name,
          maxLines: 4,
          height: 63,
          fit: {
            slotId: `decision.${field}`,
            fieldPath: ["decision", field],
          },
        };
      })}
    />
  );
}
