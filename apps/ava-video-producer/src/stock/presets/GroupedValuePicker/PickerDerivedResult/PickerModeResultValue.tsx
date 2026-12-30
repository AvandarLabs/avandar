import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import type { PickerModeResultLayout } from "./usePickerModeResultLayout";
import type { ReactNode } from "react";

type Props = {
  layout: PickerModeResultLayout;
  /** Whether missing is the most frequent value. It has no unit. */
  isMissing: boolean;
};

/** The most frequent value, named as the mode, with its unit under it. */
export function PickerModeResultValue({
  layout,
  isMissing,
}: Readonly<Props>): ReactNode {
  const { rooms, left, unitX, nameType, valueType, container } = layout;
  const ink = useCardInk("elevated");
  const labels = [
    { slot: "kind", x: left, type: nameType, fieldPath: ["rule"] },
    {
      slot: "result",
      x: left,
      type: valueType,
      fieldPath: isMissing ? ["labels", "missing"] : ["observations"],
    },
    { slot: "unit", x: unitX, type: nameType, fieldPath: ["labels", "unit"] },
  ] as const;
  return (
    <>
      {labels
        .slice(0, isMissing ? 2 : 3)
        .map(({ slot, x, type, fieldPath }) => {
          const slotId = `derivedResult.${slot === "result" ? "value" : slot}`;
          return (
            <RoomyLabel
              key={slot}
              {...rooms[slot]}
              {...{ x, type }}
              card="elevated"
              fit={{ slotId, fieldPath, container }}
            />
          );
        })}
      {isMissing ? null : (
        <PaintedFitText fitted={layout.unitName} color={ink} />
      )}
    </>
  );
}
