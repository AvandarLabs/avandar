import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PluginCheckedText } from "./PluginCheckedText";
import { UtilityModule } from "./UtilityModule";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};

/** Installed once the utility seats, deferred once declined, else empty. */
function _getSocketStatusSlotId({
  input,
  frame,
  installation,
}: Readonly<{
  input: Input;
  frame: number;
  installation: number;
}>): string {
  return installation === 1
    ? "copy.installed"
    : input.installation.choice === "defer" && frame >= 56
      ? "copy.deferred"
      : "copy.emptySocket";
}

/** A single utility approaches and enters only the authored install socket. */
export function UtilitySocket({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const installation =
    input.installation.choice === "install"
      ? motion.ramp(frame, 56, motion.scale(34), motion.travel.easing)
      : 0;
  const y = Motion.mix({ t: installation, from: 78, to: 197 });
  const statusSlotId = _getSocketStatusSlotId({ input, frame, installation });
  return (
    <g>
      <StockRect
        data-tool-socket=""
        data-socket-occupied={installation === 1}
        x={500}
        y={192}
        width={395}
        height={110}
        rx={scales.corner(tokens.corner.card)}
        fill="none"
        stroke={tokens.color.line}
        strokeDasharray={atomic.dash.long.join(" ")}
      />
      {frame >= 12 ? (
        <g
          opacity={motion.ramp(frame, 12, motion.scale(30))}
          data-installed-utility={installation === 1 ? "single" : undefined}
        >
          <UtilityModule y={y} accent={accent} />
        </g>
      ) : null}
      <g>
        <PluginCheckedText slotId={statusSlotId} />
      </g>
    </g>
  );
}
