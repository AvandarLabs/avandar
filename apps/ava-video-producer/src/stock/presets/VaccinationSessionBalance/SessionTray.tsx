import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import { SessionWall } from "./SessionWall";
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
    <SessionWall
      getPath={(give) => {
        return `M${tray.left - outset - give} ${top} V${floorY + give} H${tray.right + outset + give} V${top}`;
      }}
      profile={tokens.sketch.shape}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
