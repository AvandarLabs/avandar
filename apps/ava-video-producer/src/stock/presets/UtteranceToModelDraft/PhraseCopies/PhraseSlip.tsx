import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Edges } from "../draftLayoutHelpers";
import type { ReactNode } from "react";

/**
 * The slip a phrase travels on, just as large as its words. It hides the
 * lines that it passes, so the words can be read all the way.
 */
export function PhraseSlip({
  box: { left, top, right, bottom },
  accent,
}: Readonly<{ box: Edges; accent: string }>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const fill = useCopyFill();
  return (
    <SteadyRect
      x={left}
      y={top}
      width={right - left}
      height={bottom - top}
      rx={scales.corner(corner.chip)}
      {...{ fill, strokeWidth }}
      stroke={accent}
    />
  );
}
