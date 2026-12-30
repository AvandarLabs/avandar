import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useAliquotStrokes } from "../useAliquotStrokes";
import { getTubeShape } from "./getTubeShape";
import type { ReactNode } from "react";

type Props = { id: string; x: number };

/** The empty tube, which stays when all of its volume has left. */
export function AliquotTubeOutline({ id, x }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useAliquotStrokes();
  return (
    <g data-tube-outline={id}>
      <SteadyShape
        shape={getTubeShape(x)}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeWidth={strokes.outline}
      />
    </g>
  );
}
