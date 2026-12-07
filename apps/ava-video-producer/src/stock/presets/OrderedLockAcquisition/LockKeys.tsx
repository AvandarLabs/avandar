import { SketchedShape } from "../../primitives/SketchedShape";
import { getLockStateFromFrame } from "./getLockStateFromFrame";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Exclusive keys follow their authored ownership and motion. */
export function LockKeys({
  input,
  frame,
  accent,
  tokens,
  scales,
  motion,
}: Readonly<Props>): ReactNode {
  return input.resources.map((resource, resourceIndex) => {
    const state = getLockStateFromFrame({
      frame,
      input,
      resourceIndex,
      motion,
    });
    return (
      <g
        key={resource.id}
        data-lock-key={resource.id}
        data-key-owner={state.owner}
      >
        <SketchedShape
          shape={{ kind: "circle", cx: state.x, cy: state.y, r: 11 }}
          profile={tokens.sketch.shape}
          fill={state.owner ? accent : tokens.color.accentAlt}
          stroke={tokens.color.text}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      </g>
    );
  });
}
