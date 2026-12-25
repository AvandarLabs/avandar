import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Box } from "./getMapBoxFromRect";
import type { ReactNode } from "react";

type Props = { id: string; outer: Box; inner: Box };
type Line = { x1: number; y1: number; x2: number; y2: number };

/** The heaviest line. */
const HEAVIEST = 2.5;
/** What is kept free of hatch on both sides of a line. */
const AIR = 3;

/** From each side of the outer box straight to the inner one. */
function _getLines({ outer, inner }: Readonly<Omit<Props, "id">>): Line[] {
  const x = outer.x + outer.width / 2;
  const y = outer.y + outer.height / 2;
  const [right, bottom] = [outer.x + outer.width, outer.y + outer.height];
  return [
    { x1: x, y1: outer.y, x2: x, y2: inner.y },
    { x1: right, y1: y, x2: inner.x + inner.width, y2: y },
    { x1: x, y1: bottom, x2: x, y2: inner.y + inner.height },
    { x1: outer.x, y1: y, x2: inner.x, y2: y },
  ];
}

/** The same distance, measured on all four sides of a plot. */
export function MeasureLines({ id, outer, inner }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const lines = _getLines({ outer, inner }).map((line) => {
    return { ...line, key: `${line.x1} ${line.y1}` };
  });
  return (
    <g data-dimension-ticks={id}>
      {lines.map(({ key, ...line }) => {
        return (
          <SteadyShape
            key={key}
            shape={{ kind: "line", ...line }}
            profile={sketch.shape}
            stroke={color.surface}
            strokeWidth={strokeWidth + 2 * AIR}
          />
        );
      })}
      {lines.map(({ key, ...line }) => {
        return (
          <SteadyShape
            key={key}
            shape={{ kind: "line", ...line }}
            profile={sketch.shape}
            stroke={color.accentAlt}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </g>
  );
}
