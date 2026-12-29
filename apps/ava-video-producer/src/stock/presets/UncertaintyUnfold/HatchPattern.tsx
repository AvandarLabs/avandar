import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { patternId: string; accent: string };

/** The hatching that fills the band. */
export function HatchPattern({
  patternId,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <defs>
      <pattern
        id={patternId}
        width={10}
        height={10}
        patternUnits="userSpaceOnUse"
      >
        <SketchedShape
          shape={{ kind: "path", d: "M-2 2 L2 -2 M0 10 L10 0 M8 12 L12 8" }}
          profile={tokens.sketch.shape}
          stroke={accent}
          strokeOpacity={tokens.alpha.guide}
        />
      </pattern>
    </defs>
  );
}
