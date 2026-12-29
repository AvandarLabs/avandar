import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The length that every line is given, so that a share of it is a length. */
const WHOLE = 1;

type Props = {
  d: string;
  /** How much of it is drawn, from 0 to 1. */
  progress: number;
  color: string;
  width: number;
};

/** A line that is drawn from its start on. Without progress nothing shows. */
export function GrowingLine({
  d,
  progress,
  color,
  width,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  // Browsers paint the round end of a dash even where the dash has no length.
  return progress <= 0 ? undefined : (
    <SteadyShape
      shape={{ kind: "path", d }}
      profile={sketch.shape}
      pathLength={WHOLE}
      stroke={color}
      strokeWidth={width}
      strokeLinejoin="round"
      strokeDasharray={WHOLE}
      strokeDashoffset={WHOLE - progress}
    />
  );
}
