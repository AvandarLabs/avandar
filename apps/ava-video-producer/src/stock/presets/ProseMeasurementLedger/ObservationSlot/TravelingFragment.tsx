import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { roleMessages } from "../ProseMeasurementLedger.controls";
import type { CheckedWrappedTextSlotContext } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getObservationSlotFromFrame } from "../getObservationSlotFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
};

function _translateSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const deltaX = x - slot.x;
  const deltaY = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + deltaX,
          y: slot.availableBounds.y + deltaY,
        }
      : undefined,
  };
}

/** The selected text on its way to the slot, with its role's caption. */
export function TravelingFragment({ scene }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const movingSlot = _translateSlot(
    useStockWrappedTextSlot(`observations.${scene.role}.movingLabel`),
    scene.x,
    scene.y - 22,
  );
  const valueSlot = _translateSlot(
    useStockWrappedTextSlot(`observations.${scene.role}.value`),
    scene.x,
    scene.y,
  );
  const movingLabel = roleMessages[scene.role].message;
  return (
    <g opacity={scene.opacity}>
      <rect
        data-transfer-role={scene.role}
        x={scene.x}
        y={scene.y - 18}
        width={244}
        height={70}
        fill={tokens.color.surface}
        fillOpacity={scene.progress * atomic.opacity["70"]}
      />
      <g opacity={scene.movingCaptionOpacity}>
        <LabelSlots
          labels={[[movingLabel, scene.x, scene.y - 22, 244, 12, 1]]}
          slotContexts={[movingSlot]}
        />
      </g>
      <LabelSlots
        labels={[[scene.value, scene.x, scene.y, 244, 16, 3]]}
        slotContexts={[valueSlot]}
      />
    </g>
  );
}
