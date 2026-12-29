import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClinicCross } from "../ClinicCross";
import { useClinicLine } from "../useClinicLine";
import { VehicleWheel } from "./VehicleWheel";
import type { ClinicPose } from "../getClinicSceneFromFrame";
import type { ReactNode } from "react";

type Props = { pose: ClinicPose; accent: string };

/** The moving clinic: one van whose awning is out while it is open. */
export function ClinicVehicle({
  pose: { x, y, awning },
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const bodyLine = useClinicLine("body");
  return (
    <g
      data-clinic="vehicle"
      data-x={x}
      data-y={y}
      transform={`translate(${x} ${y})`}
    >
      <SteadyShape
        shape={{ kind: "path", d: "M-42 -21 H23 L42 -3 V18 H-42 Z" }}
        profile={tokens.sketch.shape}
        fill={tokens.color.elevated}
        stroke={accent}
        strokeWidth={bodyLine}
      />
      <path d="M25 -15 L35 -3 H25 Z" fill={tokens.color.accentAlt} />
      <ClinicCross x={-16} y={-1} reach={10} line="cross" accent={accent} />
      <VehicleWheel cx={-26} />
      <VehicleWheel cx={28} />
      <path
        data-awning="clinic"
        d={`M-42 -22 H20 L${20 + awning * 10} ${-22 - awning * 22} H${-42 - awning * 10} Z`}
        fill={accent}
        opacity={atomic.opacity["55"]}
      />
    </g>
  );
}
