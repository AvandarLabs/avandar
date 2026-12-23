import { Motion } from "../../../motion";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LinkPlace } from "./getDialogueLayout";
import type { ReactNode } from "react";

type Props = {
  turnIndex: number;
  place: LinkPlace;
  /** How far it has grown from the original, from 0 to 1. */
  progress: number;
};

/** The arrowhead's length, and half its width. */
const HEAD = { length: 8, reach: 5 };

/**
 * A solid arrow from an original to its interpretation. It runs from card to
 * card, never between people, whose sightline is dashed and has no head.
 */
export function CardLink({
  turnIndex,
  place: { x1, y1, x2, y2 },
  progress,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
  const tip = {
    x: Motion.mix({ t: progress, from: x1, to: x2 }),
    y: Motion.mix({ t: progress, from: y1, to: y2 }),
  };
  // A head longer than the line so far would stick out behind the start.
  const share = Math.min(1, (progress * length) / HEAD.length);
  const [back, side] = [HEAD.length * share, HEAD.reach * share];
  const barbs = [1, -1].map((sign) => {
    const x = tip.x - back * dx - sign * side * dy;
    const y = tip.y - back * dy + sign * side * dx;
    return `${x} ${y}`;
  });
  return (
    <g data-card-link={turnIndex}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x1} ${y1} L${tip.x} ${tip.y} M${barbs[0]} L${tip.x} ${tip.y} L${barbs[1]}`,
        }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={scales.stroke(stroke.default)}
        strokeLinejoin="round"
      />
    </g>
  );
}
