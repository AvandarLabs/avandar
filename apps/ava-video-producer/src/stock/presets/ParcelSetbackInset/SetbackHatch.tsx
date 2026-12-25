import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { hatchId: string; accent: string };

/** The side of the square that the hatch repeats. */
const TILE = 8;
/** The heaviest line, so that the hatch never closes into an area. */
const HEAVIEST = 1.5;

/** The hatch of everything that has to stay free. */
export function SetbackHatch({ hatchId, accent }: Readonly<Props>): ReactNode {
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <defs>
      <pattern
        id={hatchId}
        width={TILE}
        height={TILE}
        patternUnits="userSpaceOnUse"
      >
        <SketchedShape
          shape={{ kind: "path", d: "M-1 1L1 -1M0 8L8 0M7 9L9 7" }}
          profile={sketch.shape}
          stroke={useQuietLineColor({ accent, on: "surface" })}
          strokeWidth={strokeWidth}
          strokeOpacity={alpha.dimmed}
        />
      </pattern>
    </defs>
  );
}
