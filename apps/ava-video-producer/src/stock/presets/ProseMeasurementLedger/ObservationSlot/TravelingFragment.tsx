import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { roleMessages } from "../ProseMeasurementLedger.controls";
import type { getObservationSlotFromFrame } from "../getObservationSlotFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
};

/** The selected text on its way to the slot, with its role's caption. */
export function TravelingFragment({ scene }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const caption = roleMessages[scene.role].message;
  const valueBounds = { x: scene.x, y: scene.y - 18, width: 244, height: 70 };
  return (
    <g opacity={scene.opacity}>
      <rect
        data-transfer-role={scene.role}
        {...valueBounds}
        fill={tokens.color.surface}
        fillOpacity={scene.progress * atomic.opacity["70"]}
      />
      <g opacity={scene.movingCaptionOpacity}>
        <LabelSlots
          labels={[[caption, scene.x, scene.y - 22, 244, 12, 1]]}
          fits={[
            {
              slotId: `observations.${scene.role}.movingLabel`,
              fieldPath: ["fragments", scene.fragmentIndex, "role"],
            },
          ]}
        />
      </g>
      <LabelSlots
        labels={[[scene.value, scene.x, scene.y, 244, 16, 3]]}
        fits={[
          {
            slotId: `observations.${scene.role}.value`,
            fieldPath: ["fragments", scene.fragmentIndex, "text"],
            bounds: valueBounds,
          },
        ]}
      />
    </g>
  );
}
