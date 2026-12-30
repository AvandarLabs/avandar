import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CASE_RADIUS } from "../detourStage.constants";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the case. */
  from: Readonly<{ x: number; y: number }>;
  /** The name's sides, and its edge toward the case. */
  tag: Readonly<{ left: number; right: number; edge: number }>;
  opacity: number;
};

/** The widest leader. It runs in the narrow gap between case and name. */
const MAX_LEADER = 3;
/** Between the leader and the letters it points at. */
const TAG_GAP = 3;
/** How far inside the name's sides the leader ends. */
const TAG_INSET = 5;

/** A short line from the case to its name. */
export function CaseLeader({ from, tag, opacity }: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (opacity <= 0) {
    return null;
  }
  const middle = (tag.left + tag.right) / 2;
  const x = Math.max(
    Math.min(tag.left + TAG_INSET, middle),
    Math.min(Math.max(tag.right - TAG_INSET, middle), from.x),
  );
  const y = tag.edge + Math.sign(from.y - tag.edge) * TAG_GAP;
  const length = Math.hypot(x - from.x, y - from.y);
  const start = CASE_RADIUS / length;
  return (
    <g data-case-leader="true" opacity={opacity}>
      <SteadyShape
        shape={{
          kind: "line",
          x1: from.x + (x - from.x) * start,
          y1: from.y + (y - from.y) * start,
          x2: x,
          y2: y,
        }}
        profile={sketch.shape}
        stroke={color.textMuted}
        strokeWidth={Math.min(MAX_LEADER, scales.stroke(stroke.outline))}
      />
    </g>
  );
}
