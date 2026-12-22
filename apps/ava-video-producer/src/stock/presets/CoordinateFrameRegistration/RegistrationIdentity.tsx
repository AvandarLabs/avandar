import { Text } from "../../graphics-common/Text";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { makeRegisteredLandmarksFromInputAndFrame } from "./makeRegisteredLandmarksFromInputAndFrame";
import type { ReactNode } from "react";

/** Paints registration identity at its authored placement. */
export function RegistrationIdentity({
  point,
}: Readonly<{
  point: ReturnType<typeof makeRegisteredLandmarksFromInputAndFrame>[number];
}>): ReactNode {
  return (
    <>
      <Text
        role="data"
        x={40 + point.index * 220}
        y={445}
        fit={{
          slotId: `landmarks.${point.index}.number`,
          fieldPath: ["landmarks", point.index],
        }}
      >
        {point.index + 1}·
      </Text>
      <LabelSlots
        fits={[
          {
            slotId: `landmarks.${point.index}.label`,
            fieldPath: ["landmarks", point.index, "label"],
          },
          {
            slotId: `landmarks.${point.index}.id`,
            fieldPath: ["landmarks", point.index, "id"],
          },
        ]}
        labels={[
          [point.label, 66 + point.index * 220, 445, 190, 12, 3],
          [point.id, 40 + point.index * 220, 493, 210, 12, 1],
        ]}
      />
    </>
  );
}
