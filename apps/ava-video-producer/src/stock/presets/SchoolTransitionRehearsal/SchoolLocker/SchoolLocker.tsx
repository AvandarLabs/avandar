import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FLOOR_Y, LOCKER } from "../rehearsalLayout.constants";
import { LockerDoor } from "./LockerDoor";
import { LockerInside } from "./LockerInside";
import type { ReactNode } from "react";

type Props = { stopId: string; doorAngle: number; accent: string };

/** The locker against the wall. Its inside is there once the door gives way. */
export function SchoolLocker({
  stopId,
  doorAngle,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = useCappedStroke("default");
  return (
    <g data-locker={stopId}>
      <SteadyRect
        x={LOCKER.x}
        y={LOCKER.top}
        width={LOCKER.width}
        height={FLOOR_Y - LOCKER.top}
        fill={color.surface}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      {doorAngle > 0 ? <LockerInside accent={accent} /> : undefined}
      <LockerDoor {...{ stopId, accent }} angle={doorAngle} />
    </g>
  );
}
