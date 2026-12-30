import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCatchmentShapesFromInput } from "./getCatchmentShapesFromInput";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** The prefix of the mask and the filter. */
  identity: string;
  accent: string;
  progress: number;
};

/**
 * What the areas cover together. One rectangle seen through all of them has
 * the same shade everywhere, and the edge runs only around the outside.
 */
export function UnionArea({
  input,
  identity,
  accent,
  progress,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <g opacity={progress}>
      <rect
        data-union-fill=""
        x={50}
        y={140}
        width={520}
        height={320}
        mask={`url(#${identity}-union)`}
        fill={accent}
        opacity={atomic.opacity["25"]}
      />
      <g data-union-boundary="" filter={`url(#${identity}-edge)`}>
        {getCatchmentShapesFromInput(input).map(({ id, points }) => {
          return <polygon key={id} points={points} fill={accent} />;
        })}
      </g>
    </g>
  );
}
