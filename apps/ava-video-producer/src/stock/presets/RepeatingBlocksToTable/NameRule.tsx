import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  /** The middle of the name it stands beside. */
  middle: number;
  height: number;
  color: string;
};

/**
 * The short rule beside a name, in its section's color. It ties a section to
 * its row, so it stands at the same height beside both of their names.
 */
export function NameRule({
  x,
  middle,
  height,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-name-rule="">
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${middle - height / 2} v${height}` }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={useCappedStroke("emphasis")}
      />
    </g>
  );
}
