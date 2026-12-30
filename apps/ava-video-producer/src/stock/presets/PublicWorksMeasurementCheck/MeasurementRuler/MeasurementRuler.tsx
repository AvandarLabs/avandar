import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getEndX } from "../getEndX";
import { MOST_UNITS } from "../measurementLayout.constants";
import { RulerLine } from "./RulerLine";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** The room of the number under a tick, and of the unit behind the last. */
const NUMBER = {
  y: 424,
  width: 40,
  maxLines: 1,
  bottom: 430,
  anchor: "middle",
} as const;
const UNIT = { y: 390, width: 176, maxLines: 4, bottom: 429 };
const UNIT_GAP = 16;

/**
 * The scale that both lengths are read off. It is numbered from zero to the
 * next whole number after the longer one, and named by the input's unit.
 */
export function MeasurementRuler({
  input: { specification, observation },
}: Readonly<Props>): ReactNode {
  const longest = Math.max(specification.length, observation.length);
  const last = Math.min(MOST_UNITS, Math.floor(longest) + 1);
  const numbers = Array.from({ length: last + 1 }, (_, index) => {
    return { ...NUMBER, text: String(index), x: getEndX(index) };
  });
  const unit = {
    ...UNIT,
    text: specification.unit,
    x: getEndX(last) + UNIT_GAP,
  };
  const numberType = useRoomyType({ step: "3xs", rooms: numbers });
  const unitType = useRoomyType({ step: "xs", rooms: [unit] });
  return (
    <g>
      <RulerLine last={last} />
      {numbers.map((number) => {
        return (
          <RoomyLabel
            key={number.text}
            {...number}
            type={numberType}
            fit={{ slotId: `ruler.${number.text}`, fieldPath: [] }}
          />
        );
      })}
      <RoomyLabel
        {...unit}
        type={unitType}
        fit={{
          slotId: "specification.unit",
          fieldPath: ["specification", "unit"],
        }}
      />
    </g>
  );
}
