import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHIP_SIZE, type ChipSide } from "./getChipSides";
import type { GlobePlace } from "./getGlobePlaces";
import type { ReactNode } from "react";

type Props = { id: string; place: GlobePlace; side: ChipSide };

/** The short line from a mark to its number, painted under the marks. */
export function CaseLink({
  id,
  place: { x, y },
  side,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  // It ends just inside the chip, which is painted over it.
  const share =
    1 - (CHIP_SIZE / 2 - 1) / Math.max(Math.abs(side.x), Math.abs(side.y));
  return (
    <g data-leader={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${y} L${x + side.x * share} ${y + side.y * share}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.guide), 2)}
      />
    </g>
  );
}
