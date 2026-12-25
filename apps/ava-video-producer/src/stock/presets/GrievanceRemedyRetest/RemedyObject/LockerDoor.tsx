import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCKER_TOP } from "../getObjectPose";
import { FLOOR_Y, OBJECT_SIDES } from "../remedyLayout.constants";
import type { ObjectPose } from "../getObjectPose";
import type { ReactNode } from "react";

type Props = { object: ObjectPose; accent: string };

const HANDLE = { width: 8, height: 36 };

/** The door of `LockerObject` that the resident presses, with its handle. */
export function LockerDoor({
  object: { door, control },
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const [hingeX] = OBJECT_SIDES;
  const { edgeX, overhang } = door;
  return (
    <g>
      <g data-locker-door="operated">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${hingeX} ${LOCKER_TOP} L${edgeX} ${LOCKER_TOP - overhang} V${FLOOR_Y + overhang} L${hingeX} ${FLOOR_Y} Z`,
          }}
          profile={sketch.shape}
          fill={color.surface}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
      <rect
        data-object-operation="handle"
        x={control.x - HANDLE.width / 2}
        y={control.y - HANDLE.height / 2}
        width={HANDLE.width}
        height={HANDLE.height}
        rx={scales.corner(2)}
        fill={accent}
      />
    </g>
  );
}
