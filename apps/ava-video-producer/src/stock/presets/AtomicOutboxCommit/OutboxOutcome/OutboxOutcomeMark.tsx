import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OUTBOX_FRAME } from "../outboxLayout.constants";
import type { OutboxState } from "../getOutboxStateFromInput";
import type { ReactNode } from "react";

type Props = Pick<OutboxState, "isCommitted"> & { accent: string };

/** Its middle, between the two halves and well inside their frame. */
const Y = 476;
/** The radius of the commit stamp, and of the open circle for an abort. */
const RADIUS = { stamp: 12, open: 10 };
const TICK = "M-5.5 0.5 L-1.5 4.5 L5.5 -4";
const BAR = "M-5 0 H5";
/** The heaviest line that keeps the shape of the mark clear. */
const HEAVIEST = 3;

/** One stamp for both halves, or for an abort an open circle with a bar. */
export function OutboxOutcomeMark({
  isCommitted,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("emphasis"), HEAVIEST);
  const line = { profile: sketch.shape, strokeWidth };
  const place = `translate(${OUTBOX_FRAME.middle} ${Y})`;
  const ink = text.graphic.data.color;
  return isCommitted ? (
    <g data-commit-stamp="true" transform={place}>
      <circle r={RADIUS.stamp} fill={accent} />
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: TICK }}
        stroke={color.ground}
      />
    </g>
  ) : (
    <g data-abort-mark="true" transform={place}>
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: 0, cy: 0, r: RADIUS.open }}
        stroke={ink}
      />
      <SteadyShape {...line} shape={{ kind: "path", d: BAR }} stroke={ink} />
    </g>
  );
}
