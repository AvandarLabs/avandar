import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PORT_RADIUS, type Point } from "../releaseLayout.constants";
import type { ReactNode } from "react";

type Props = {
  issueId: string;
  port: Point;
  /** The outer edge of the point's mark in the list. */
  markX: number;
  accent: string;
  strokeWidth: number;
};

/** The end of a line beside its row, and the way from there to the mark. */
export function LinePort({
  issueId,
  port: { x, y },
  markX,
  accent,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const line = { profile: sketch.shape, stroke: accent };
  return (
    <>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: PORT_RADIUS }}
        data-register-port={issueId}
        {...line}
        strokeWidth={Math.min(2, strokeWidth)}
      />
      <SteadyShape
        shape={{ kind: "path", d: `M${x + PORT_RADIUS} ${y} H${markX}` }}
        {...line}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
