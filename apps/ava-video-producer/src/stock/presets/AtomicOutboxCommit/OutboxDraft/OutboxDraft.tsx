import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCueProgress } from "../../GroupedValuePicker/getPickerCueProgress";
import { PickerFadeIn } from "../../GroupedValuePicker/PickerFadeIn";
import { OutboxCard } from "../OutboxCard";
import { OUTBOX_CUES } from "../outboxCues.constants";
import { useOutboxCardBox } from "../useOutboxCardBox";
import { OutboxDraftWords } from "./OutboxDraftWords";
import type { Input } from "../AtomicOutboxCommit.schema";
import type { OutboxState } from "../getOutboxStateFromInput";
import type { OutboxSide } from "../outboxLayout.constants";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  state: OutboxState;
  side: OutboxSide;
  frame: number;
};

/** The longest the second draft follows the first, and the card appears. */
const LATEST = { second: 8, card: 12 };
/** Frames between the drafts, as the theme spreads them. */
const SPREAD = 6;
/** Frames the empty card takes to go, as the theme's tempo scales them. */
const CLEAR_FRAMES = 12;

/**
 * One half as a draft: a dashed card that is written before the outcome. The
 * outcome takes its words at once, and the empty card goes after them.
 */
export function OutboxDraft({
  input,
  state: { isResolved },
  side,
  frame,
}: Readonly<Props>): ReactNode {
  const { alpha, color } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const box = useOutboxCardBox({ side, kind: "draft" });
  const { write, outcome, clearEnd } = OUTBOX_CUES;
  const delay = Math.min(motion.scaleStagger(SPREAD) || 0, LATEST.second);
  const cue = side === "local" ? write : write + delay;
  const cleared = getPickerCueProgress({
    frame,
    cue: outcome,
    frames: motion.scale(CLEAR_FRAMES),
    last: clearEnd,
    easing: motion.reveal.easing,
  });
  return cleared === 1 ? null : (
    <PickerFadeIn
      data-provisional-half={side}
      data-correlation-id={input.change.id}
      frame={frame}
      cue={cue}
      last={cue + LATEST.card}
      step="reveal"
    >
      <g opacity={cleared === 0 ? undefined : 1 - cleared}>
        <OutboxCard
          name={`draft-${side}`}
          box={box}
          fill="none"
          stroke={color.highlight}
          strokeOpacity={alpha.guide}
          strokeDasharray={atomic.dash.medium.join(" ")}
        />
      </g>
      {isResolved ? undefined : (
        <OutboxDraftWords {...{ input, side, box, cue, frame }} />
      )}
    </PickerFadeIn>
  );
}
