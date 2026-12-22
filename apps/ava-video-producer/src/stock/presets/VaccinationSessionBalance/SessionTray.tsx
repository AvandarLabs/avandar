import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { ReactNode } from "react";

type Props = {
  tray: { left: number; right: number; terminalY: number };
  top: number;
  color: string;
};

/**
 * An open-topped tray for units that reach no recipient, painted just
 * outside the space its units may use. `SessionFurniture` draws one for
 * remaining stock and one for recorded loss.
 */
export function SessionTray({ tray, top, color }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { unit, wallClearance } = SESSION_GEOMETRY;
  const strokeWidth = scales.stroke(tokens.stroke.hairline);
  const outset = 1 + strokeWidth / 2;
  const floorY =
    tray.terminalY + unit.height / 2 + wallClearance + strokeWidth / 2;
  return (
    <SketchedShape
      shape={{
        kind: "path",
        d: `M${tray.left - outset} ${top} V${floorY} H${tray.right + outset} V${top}`,
      }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
