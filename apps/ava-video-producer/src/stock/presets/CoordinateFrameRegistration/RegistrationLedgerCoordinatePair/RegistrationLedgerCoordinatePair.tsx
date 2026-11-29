import { FitText } from "../../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../../primitives/FitText/getFitTextSizeFromSlot";
import { getRegistrationTextSlot } from "../getCoordinateFrameRegistrationTextSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CoordinateFrameRegistration.schema";
import type { makeRegisteredLandmarksFromInputAndFrame } from "../makeRegisteredLandmarksFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  slots: readonly TextSlot[];
  point: ReturnType<typeof makeRegisteredLandmarksFromInputAndFrame>[number];
};

/** Renders the coordinate pair with authored geometry. */
export function RegistrationLedgerCoordinatePair({
  input,
  point,
  slots,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showCoordinatePairs ? (
        <g data-coordinate-pair={point.id}>
          {["sourcePair", "targetPair"].map((name) => {
            const slot = getRegistrationTextSlot(
              slots,
              `landmarks.${point.index}.${name}`,
            );
            if (slot.policy === "single-line") {
              throw new Error(
                `Expected wrapped registration slot ${slot.slotId}`,
              );
            }
            return (
              <FitText
                key={name}
                text={slot.text}
                x={slot.x}
                y={slot.y}
                width={slot.width}
                fontSize={getFitTextSizeFromSlot(slot)}
                maxLines={slot.maxLines}
                breakLongWords
                normalizeWhitespace
                slotContext={{ ...slot, checked: true }}
              />
            );
          })}
        </g>
      ) : undefined}
    </>
  );
}
