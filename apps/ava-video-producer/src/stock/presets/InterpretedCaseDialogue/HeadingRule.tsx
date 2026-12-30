import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDialogueLine } from "./useDialogueLine";
import type { ReactNode } from "react";

type Props = {
  left: number;
  right: number;
  y: number;
  /** The stretch it leaves free for the heading. */
  gap: { from: number; to: number };
};

/** A quiet line that takes a heading from the first card to the last. */
export function HeadingRule({
  left,
  right,
  y,
  gap,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${left} ${y} H${gap.from} M${gap.to} ${y} H${right}`,
      }}
      profile={sketch.shape}
      stroke={color.inactive}
      strokeWidth={useDialogueLine("rule")}
    />
  );
}
