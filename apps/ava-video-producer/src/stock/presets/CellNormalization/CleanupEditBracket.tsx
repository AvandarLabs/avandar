import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { rowId: string; accent: string };

/** Keeps a quiet bracket around the committed replacement. */
export function CleanupEditBracket({
  rowId,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-edit-bracket={rowId}>
      <SteadyShape
        shape={{ kind: "path", d: "M80 6h-5v26h5M468 6h5v26h-5" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(3, scales.stroke(tokens.stroke.hairline))}
        opacity={atomic.opacity["30"]}
      />
    </g>
  );
}
