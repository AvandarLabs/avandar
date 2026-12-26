import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSectionColor } from "./useSectionColor";
import type { Room } from "./layout.types";
import type { ReactNode } from "react";

type Props = {
  room: Room;
  blockIndex: number;
  accent: string;
  [data: `data-${string}`]: string;
};

/**
 * The light on one end of a value that has no free way to its cell. The line
 * and the cell light up on the same frames and in their section's color.
 */
export function LitBox({
  room: { x, width, top, bottom },
  blockIndex,
  accent,
  ...data
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const color = useSectionColor({ blockIndex, accent });
  return (
    <SteadyRect
      {...data}
      {...{ x, y: top, width, height: bottom - top, strokeWidth }}
      stroke={color}
      fill={color}
      fillOpacity={scales.wash(alpha.wash)}
    />
  );
}
