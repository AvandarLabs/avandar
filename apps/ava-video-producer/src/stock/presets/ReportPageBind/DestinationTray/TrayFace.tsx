import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { left: number; right: number; top: number; bottom: number };
/** One flat piece of the tray's front, for `TrayFront` and `TrayLip`. */
export function TrayFace({
  left,
  right,
  top,
  bottom,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${left} ${top}V${bottom}H${right}V${top}Z` }}
      profile={tokens.sketch.shape}
      fill={tokens.color.elevated}
      stroke={tokens.color.line}
      strokeWidth={scales.stroke(tokens.stroke.default)}
    />
  );
}
