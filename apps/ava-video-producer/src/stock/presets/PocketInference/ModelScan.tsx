import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Point = { x: number; y: number };

type Props = {
  /** The two ends of the pulse's way through the model. */
  points: readonly Point[];
  /** How far through the model the pulse is, past 0 and 1 outside of it. */
  progress: number;
  strokeWidth: number;
  accent: string;
};

/**
 * The rule under the model's name. It follows the pulse through the model and
 * runs out behind it, so there is none before or after.
 */
export function ModelScan({
  points: [start, end],
  progress,
  strokeWidth,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (progress <= 0 || progress >= 1) {
    return undefined;
  }
  const getX = (share: number): number => {
    return start.x + (end.x - start.x) * share;
  };
  // The tail sets out halfway and catches up with the pulse at the end.
  const tail = Math.max(0, 2 * progress - 1);
  return (
    <g data-model-scan="active">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${getX(tail)} ${start.y} H${getX(progress)}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
