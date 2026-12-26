import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSectionColor } from "../useSectionColor";
import type { ReactNode } from "react";

type Props = {
  /** The whole line, from the end it grows from. */
  d: string;
  /** How much of it is there, from 0 to 1. */
  progress: number;
  accent: string;
  /** The section whose row it runs along, or none for a column. */
  blockIndex?: number;
};

/**
 * A line that shows which cells belong together. A dash uncovers it, so a
 * line drawn by hand keeps its shape while it grows.
 */
export function CheckLine({
  d,
  progress,
  accent,
  blockIndex = 0,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "path", d }}
      profile={sketch.shape}
      stroke={useSectionColor({ blockIndex, accent })}
      strokeWidth={useCappedStroke("default")}
      pathLength={1}
      strokeDasharray={progress < 1 ? `${progress} 1` : undefined}
    />
  );
}
