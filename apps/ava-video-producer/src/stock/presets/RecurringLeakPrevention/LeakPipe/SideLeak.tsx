import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JOINT } from "../leakLayout.constants";
import { DROP_RADIUS } from "./getDrops";
import type { ReactNode } from "react";

type Props = {
  drops: ReadonlyArray<{ left: number; y: number }>;
  opacity: number;
};

/** Drops falling from the leaking joint. */
export function SideLeak({ drops, opacity }: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  return drops.length > 0 && opacity > 0 ? (
    <g data-side-leak="true" opacity={opacity}>
      {drops.map(({ left, y }) => {
        return (
          <circle
            key={left}
            cx={JOINT.x}
            cy={y}
            r={DROP_RADIUS}
            fill={accentAlt}
          />
        );
      })}
    </g>
  ) : undefined;
}
