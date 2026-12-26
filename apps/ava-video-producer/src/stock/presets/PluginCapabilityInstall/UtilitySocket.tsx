import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SOCKET, TOOL_COLUMN } from "./installPlaces";
import { useToolPose } from "./useToolPose";
import { UtilityModule } from "./UtilityModule";
import type { InstallState } from "./getInstallStateFromFrame";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  state: InstallState;
};

/** The place of the tool, what it says, and the tool outside or inside it. */
export function UtilitySocket({
  input,
  frame,
  accent,
  state: { status },
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { y, opacity } = useToolPose({ frame, input });
  const isOccupied = status === "installed";
  return (
    <g>
      <SteadyRect
        data-tool-socket=""
        data-socket-occupied={isOccupied}
        {...{ ...TOOL_COLUMN, ...SOCKET, strokeWidth }}
        rx={scales.corner(tokens.corner.card)}
        fill="none"
        stroke={quiet}
        strokeDasharray={atomic.dash.long.join(" ")}
      />
      {opacity > 0 ? (
        <g
          opacity={opacity}
          data-installed-utility={isOccupied ? "single" : undefined}
        >
          <UtilityModule {...{ input, y, accent }} />
        </g>
      ) : null}
      <FittedLabel
        text={input.copy[status]}
        fieldPath={["copy", status]}
        step="3xs"
        {...{ ...TOOL_COLUMN, y: 331, bottom: 366, maxLines: 3 }}
      />
    </g>
  );
}
