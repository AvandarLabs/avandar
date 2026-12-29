import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSlotOutline } from "../EmptySlot/useSlotOutline";
import { LUNCH_PLACES } from "../lunchPlaces.constants";
import type { ReactNode } from "react";

type Props = { accent: string; numSlots: number };

/** The edge of a tray around all of its slots. */
export function TrayOutline({ accent, numSlots }: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { strokeWidth } = useSlotOutline({ accent, isMissing: false });
  const {
    slot,
    tray: { margin },
  } = LUNCH_PLACES;
  return (
    <g data-tray="true">
      <SteadyRect
        x={slot.left - margin}
        y={-margin}
        width={slot.width + 2 * margin}
        height={numSlots * slot.step + 2 * margin - 2}
        rx={scales.corner(10)}
        fill="none"
        {...{ stroke, strokeWidth }}
      />
    </g>
  );
}
