import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLockStateFromFrame } from "./getLockStateFromFrame";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The radius of a key. */
const KEY = 11;

/** The one key of each resource, on its tray or with one operation. */
export function LockKeys({ input, frame, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  return input.resources.map(({ id }, resourceIndex) => {
    const { x, y, owner } = getLockStateFromFrame({
      frame,
      input,
      resourceIndex,
      motion,
    });
    return (
      <g key={id} data-lock-key={id} data-key-owner={owner}>
        <SteadyShape
          shape={{ kind: "circle", cx: x, cy: y, r: KEY }}
          profile={sketch.shape}
          fill={owner ? accent : color.accentAlt}
          stroke={color.text}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  });
}
