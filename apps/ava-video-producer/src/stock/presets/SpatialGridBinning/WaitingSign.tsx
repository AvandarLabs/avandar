import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** From one dot to the next, and how large each is. */
const DOT = { step: 6, radius: 1.75 };

type Props = { x: number; y: number; name: string | number };

/**
 * Three dots where a count will stand. They say that nothing has been counted
 * yet, which is not the same as a count of 0.
 */
export function WaitingSign({ x, y, name }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-waiting={name}>
      {[-DOT.step, 0, DOT.step].map((shift) => {
        return (
          <circle
            key={shift}
            cx={x + shift}
            cy={y}
            r={DOT.radius}
            fill={color.textMuted}
          />
        );
      })}
    </g>
  );
}
