import { FitText } from "../../primitives/FitText/FitText";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import {
  getChosenPlaceFromLane,
  type ConflictLane,
} from "./getConflictCandidateStateFromField";
import type { ReactNode } from "react";

type Props = { lane: ConflictLane; fieldIndex: number };

/**
 * A field's name over its row and, from the decision on, its status under it:
 * under the chosen card, or between two values that are still open.
 */
export function ConflictFieldHeading({
  lane,
  fieldIndex,
}: Readonly<Props>): ReactNode {
  const { field, input, y, decided } = lane;
  const isMeasuring = useTextFitCollector() !== undefined;
  const place = getChosenPlaceFromLane(lane);
  const status = place ? "selected" : "unresolved";
  return (
    <g>
      <FitText
        fit={{
          slotId: `fields.${fieldIndex}.label`,
          fieldPath: ["fields", fieldIndex, "label"],
        }}
        text={field.label}
        x={44}
        y={y + 10}
        width={420}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
      {decided > 0 || isMeasuring ? (
        <g opacity={decided}>
          <FitText
            fit={{
              slotId: `fields.${fieldIndex}.status`,
              fieldPath: ["labels", status],
            }}
            text={input.labels[status]}
            x={place ? place.x + 12 : 272}
            y={place ? place.top + 81 : y + 111}
            width={392}
            fontSize={12}
            maxLines={1}
            breakLongWords
            normalizeWhitespace
          />
        </g>
      ) : undefined}
    </g>
  );
}
