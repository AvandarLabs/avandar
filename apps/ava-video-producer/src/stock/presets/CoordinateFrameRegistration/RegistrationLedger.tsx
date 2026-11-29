import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRegistrationTextSlot } from "./getCoordinateFrameRegistrationTextSlots";
import { makeRegisteredLandmarksFromInputAndFrame } from "./makeRegisteredLandmarksFromInputAndFrame";
import { RegistrationLabels } from "./RegistrationLabels";
import { RegistrationLedgerCoordinatePair } from "./RegistrationLedgerCoordinatePair/RegistrationLedgerCoordinatePair";
import { useRegistrationTextSlots } from "./useRegistrationTextSlots";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Indexed identity rows associate complete labels with both coordinate pairs.
 */
export function RegistrationLedger({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const slots = useRegistrationTextSlots(input);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const points = makeRegisteredLandmarksFromInputAndFrame({
    input,
    frame,
    motion,
  });
  return (
    <g>
      {points.map((point) => {
        const prefix = `landmarks.${point.index}`;
        const number = getRegistrationTextSlot(slots, `${prefix}.number`);
        if (number.policy !== "single-line") {
          throw new Error(`Expected raw registration slot ${number.slotId}`);
        }
        return (
          <g key={point.id}>
            <Text role="data" x={number.x} y={number.y} slotContext={number}>
              {number.text}
            </Text>
            <RegistrationLabels
              slots={slots.filter((slot) => {
                return (
                  slot.slotId === `${prefix}.label` ||
                  slot.slotId === `${prefix}.id`
                );
              })}
            />
            <RegistrationLedgerCoordinatePair
              input={input}
              point={point}
              slots={slots}
            />
          </g>
        );
      })}
    </g>
  );
}
