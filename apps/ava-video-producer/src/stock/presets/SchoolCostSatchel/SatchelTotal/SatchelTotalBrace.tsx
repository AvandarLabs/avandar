import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Presentation, SatchelTotalProps } from "./SatchelTotal.types";
import type { ReactNode } from "react";

function _getBracePath({
  brace,
  braceY,
}: Readonly<{
  brace: Presentation["brace"];
  braceY: number;
}>): string {
  const mid = (brace.left + brace.right) / 2;
  return [
    `M${brace.left} ${braceY}`,
    `V${braceY + 10}`,
    `H${brace.right}`,
    `V${braceY}`,
    `M${mid} ${braceY + 10}`,
    `V${braceY + 23}`,
  ].join(" ");
}

/** The brace under the packed expenses, once they are all in. */
export function SatchelTotalBrace({
  presentation,
}: Readonly<SatchelTotalProps>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { brace, braceAt, braceEndAt, layout, accent } = presentation;
  if (presentation.frame < braceAt) {
    return undefined;
  }
  const braceProgress = motion.ramp(
    presentation.frame,
    braceAt,
    braceEndAt - braceAt,
    motion.travel.easing,
  );
  return (
    <g opacity={braceProgress} data-total-bracket="true">
      <SketchedShape
        shape={{
          kind: "path",
          d: _getBracePath({ brace, braceY: layout.braceY }),
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
      />
    </g>
  );
}
