import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TAB } from "./capacityPlaceHelpers";
import type { ReactNode } from "react";

type Props = {
  id: string;
  x: number;
  y: number;
  isSeated: boolean;
  accent: string;
};

/** The card of a tab. Until it has its place, its outline is dashed. */
export function TabCard({
  id,
  x,
  y,
  isSeated,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const copyFill = useCopyFill();
  return (
    <SteadyRect
      data-resource-tab={id}
      {...{ x, y, width: TAB.width, height: TAB.height, strokeWidth }}
      rx={scales.corner(6)}
      fill={isSeated ? color.surface : copyFill}
      stroke={accent}
      strokeDasharray={isSeated ? undefined : atomic.dash.tight.join(" ")}
    />
  );
}
