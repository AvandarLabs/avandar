import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCKER_TOP } from "../getObjectPose";
import { FLOOR_Y, OBJECT_SIDES } from "../remedyLayout.constants";
import { LockerDoor } from "./LockerDoor";
import type { ObjectPose } from "../getObjectPose";
import type { ReactNode } from "react";

type Props = { object: ObjectPose; accent: string };

/** The shelf that shows behind the open door. */
const SHELF_Y = 318;
/** The air slots of both doors, from the top of the locker. */
const SLOTS = [28, 41, 54];

/**
 * A locker with two doors that meet in the middle. The left one stands open
 * until its catch on the other door holds it.
 */
export function LockerObject({ object, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = useCappedStroke("default");
  const [left, right] = OBJECT_SIDES;
  const middle = (left + right) / 2;
  const slots = SLOTS.map((slot) => {
    return `M${middle + 20} ${LOCKER_TOP + slot} H${right - 16}`;
  }).join(" ");
  return (
    <g>
      <SteadyRect
        x={left}
        y={LOCKER_TOP}
        width={right - left}
        height={FLOOR_Y - LOCKER_TOP}
        rx={scales.corner(4)}
        fill={color.surface}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <rect
        x={left + 3}
        y={LOCKER_TOP + 3}
        width={middle - left - 3}
        height={FLOOR_Y - LOCKER_TOP - 6}
        fill={color.ground}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left + 3} ${SHELF_Y} H${middle} M${middle} ${LOCKER_TOP} V${FLOOR_Y} ${slots}`,
        }}
        profile={sketch.shape}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <LockerDoor object={object} accent={accent} />
    </g>
  );
}
