import { useCopyFill } from "../../primitives/RoomyLabel/useCopyFill";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_BADGE_RADIUS } from "./MapClusterUnfold.constants";
import type { ReactNode } from "react";

type Props = { x: number; y: number; accent: string; strokeWidth: number };

/**
 * The ring around a count, on the map and in the list of groups. Points pass
 * under it, so nothing shows through it.
 */
export function CountRing({
  x,
  y,
  accent,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: LOCATION_BADGE_RADIUS }}
      profile={sketch.shape}
      fill={useCopyFill()}
      stroke={accent}
      strokeWidth={strokeWidth}
    />
  );
}
