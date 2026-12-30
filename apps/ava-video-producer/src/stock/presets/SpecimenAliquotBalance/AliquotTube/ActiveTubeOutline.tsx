import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useAliquotStrokes } from "../useAliquotStrokes";
import { getTubeShape } from "./getTubeShape";
import type { ReactNode } from "react";

type Props = { id: string; x: number; opacity: number };

/** Marks a tube that gives or takes at the moment, with or without lineage. */
export function ActiveTubeOutline({
  id,
  x,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useAliquotStrokes();
  return (
    <g data-active-tube={id} opacity={opacity}>
      <SteadyShape
        shape={getTubeShape(x)}
        profile={tokens.sketch.shape}
        stroke={tokens.color.accentAlt}
        strokeWidth={strokes.active}
      />
    </g>
  );
}
