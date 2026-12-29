import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SessionRecipient } from "./SessionRecipient";
import type { SessionRecipientSlot } from "./getSessionLayoutFromInput/getSessionLayoutFromInput";
import type { ReactNode } from "react";

type Props = { recipients: readonly SessionRecipientSlot[]; frame: number };

const FIRST_REVEAL_AT = 66;
/** A theme's stagger is tightened before anyone fades in faster than this. */
const MIN_REVEAL_FRAMES = 8;

type GetRevealOpacityOptions = {
  frame: number;
  index: number;
  numRecipients: number;
  readyAt: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/**
 * Reveal opacity of one recipient. The theme sets the pace, tightened where
 * needed so that the last recipient is ready in time.
 */
function _getRevealOpacity({
  frame,
  index,
  numRecipients,
  readyAt,
  motion,
}: Readonly<GetRevealOpacityOptions>): number {
  const stagger = Math.min(
    motion.stagger.list,
    (readyAt - FIRST_REVEAL_AT - MIN_REVEAL_FRAMES) /
      Math.max(1, numRecipients - 1),
  );
  const revealAt = FIRST_REVEAL_AT + index * stagger;
  return motion.ramp(
    frame,
    revealAt,
    Math.min(motion.word, readyAt - revealAt),
    motion.reveal.easing,
  );
}

/**
 * Everyone who receives a unit, revealed one after another and all readable
 * before the first unit starts its descent. Drawn once by
 * `VaccinationSessionBalance`.
 */
export function SessionRecipients({
  recipients,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      {recipients.map((recipient, index) => {
        const { id, readyAt } = recipient;
        return (
          <g
            key={id}
            data-recipient={id}
            opacity={_getRevealOpacity({
              frame,
              index,
              numRecipients: recipients.length,
              readyAt,
              motion,
            })}
          >
            <SessionRecipient recipient={recipient} index={index} />
          </g>
        );
      })}
    </g>
  );
}
