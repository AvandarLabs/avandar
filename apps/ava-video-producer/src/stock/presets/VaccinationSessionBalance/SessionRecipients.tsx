import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SessionRecipient } from "./SessionRecipient";
import type { SessionRecipientSlot } from "./getSessionLayoutFromInput";
import type { ReactNode } from "react";

type Props = { recipients: readonly SessionRecipientSlot[]; frame: number };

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
        const { id, revealAt, readyAt } = recipient;
        return (
          <g
            key={id}
            data-recipient={id}
            opacity={motion.ramp(
              frame,
              revealAt,
              Math.min(motion.word, readyAt - revealAt),
              motion.reveal.easing,
            )}
          >
            <SessionRecipient recipient={recipient} index={index} />
          </g>
        );
      })}
    </g>
  );
}
