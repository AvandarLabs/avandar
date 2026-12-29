import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPathFromPointsAndProgress } from "./getPathFromPointsAndProgress";
import { getPipesFromInput } from "./getPipesFromInput";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; transfer: number };

/**
 * The two ways from the valve, as far as the gas has come. Nothing stored or
 * nothing released has no pipe.
 */
export function CarbonRibbons({
  input,
  accent,
  transfer,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { retained, released } = getPipesFromInput(input);
  const ways = [
    {
      ...released,
      mark: { "data-released-ribbon": "" },
      stroke: color.highlight,
    },
    { ...retained, mark: { "data-retained-ribbon": "" }, stroke: accent },
  ];
  return ways.map(({ mark, amount, points, width, stroke }) => {
    return (
      <g key={Object.keys(mark)[0]} {...mark} data-tonnes={amount}>
        {transfer > 0 && amount > 0 ? (
          <SteadyShape
            shape={{
              kind: "path",
              d: getPathFromPointsAndProgress({ points, progress: transfer }),
            }}
            profile={sketch.shape}
            stroke={stroke}
            strokeWidth={width}
          />
        ) : undefined}
      </g>
    );
  });
}
