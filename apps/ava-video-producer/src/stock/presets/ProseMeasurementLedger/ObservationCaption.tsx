import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { roleMessages } from "./ProseMeasurementLedger.controls";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { getObservationSlotFromFrame } from "./getObservationSlotFromFrame";
import type { ReactNode } from "react";

type CaptionProps = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
  container: TextFitContainer;
};

/** Paints the semantic role caption inside the settled ObservationFrame. */
export function ObservationCaption({
  scene,
  container,
}: Readonly<CaptionProps>): ReactNode {
  return (
    <LabelSlots
      labels={[
        [
          roleMessages[scene.role].message,
          scene.slotX + 12,
          scene.slotY + 20,
          244,
          12,
          1,
        ],
      ]}
      fits={[
        {
          slotId: `observations.${scene.role}.label`,
          fieldPath: ["fragments", scene.fragmentIndex, "role"],
          container,
        },
      ]}
    />
  );
}
