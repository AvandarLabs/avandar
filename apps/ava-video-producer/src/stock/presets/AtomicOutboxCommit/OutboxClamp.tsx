import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCueProgress } from "../GroupedValuePicker/getPickerCueProgress";
import { usePickerStroke } from "../GroupedValuePicker/usePickerStroke";
import { OUTBOX_CUES } from "./outboxCues.constants";
import { OUTBOX_FRAME } from "./outboxLayout.constants";
import type { ReactNode } from "react";

type Props = { frame: number };

/** Frames it takes to close, as the theme's tempo scales them. */
const FRAMES = 18;
/** Its height while it is open. */
const OPEN = 128;
/** Its two ends, over the outer edges of the cards. */
const ENDS = { left: 100, right: 860 };
/** Its handle, from the middle outwards and up. */
const HANDLE = { reach: 15, height: 12 };
/** The heaviest line that keeps clear of the words above. */
const HEAVIEST = 3;

/** One clamp over both halves, which closes once both are written. */
export function OutboxClamp({ frame }: Readonly<Props>): ReactNode {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const line = {
    profile: sketch.shape,
    stroke: text.graphic.data.color,
    strokeWidth: Math.min(usePickerStroke("emphasis"), HEAVIEST),
  };
  const progress = getPickerCueProgress({
    frame,
    cue: OUTBOX_CUES.clamp,
    frames: scale(FRAMES),
    last: OUTBOX_CUES.clampEnd,
    easing: travel.easing,
  });
  const y = OPEN + (OUTBOX_FRAME.top - OPEN) * progress;
  const { reach, height } = HANDLE;
  const from = OUTBOX_FRAME.middle - reach;
  return (
    <g data-commit-latch="true">
      <SteadyShape
        {...line}
        shape={{ kind: "line", x1: ENDS.left, x2: ENDS.right, y1: y, y2: y }}
      />
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${from} ${y} v${-height} h${2 * reach} v${height}`,
        }}
      />
    </g>
  );
}
