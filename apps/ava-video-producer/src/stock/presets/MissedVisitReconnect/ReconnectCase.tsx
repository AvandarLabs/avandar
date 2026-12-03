import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseHome } from "./CaseHome";
import { ContactAttempt } from "./ContactAttempt";
import { ReconnectBookingOutcome } from "./ReconnectBookingOutcome/ReconnectBookingOutcome";
import { ReconnectOutcomeMark } from "./ReconnectOutcomeMark";
import { ReturningPerson } from "./ReturningPerson";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["cases"][number];
  index: number;
  frame: number;
  accent: string;
};
/** Booking folds onto a calendar without moving the person through the door. */
export function ReconnectCase(props: Readonly<Props>): ReactNode {
  const { item, index, frame, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = 160 + index * 48;
  const rowProps = { item, index, y, frame, accent };
  return (
    <g
      data-case={item.id}
      data-outcome={item.outcome}
      opacity={motion.reveal(frame, 12 + index * motion.stagger.list)}
    >
      <CaseHome item={item} index={index} y={y} />
      <ReturningPerson {...rowProps} />
      <ContactAttempt {...rowProps} />
      <ReconnectBookingOutcome {...rowProps} />
      <ReconnectOutcomeMark
        outcome={item.outcome}
        x={395}
        y={y}
        frame={frame}
        accent={accent}
      />
    </g>
  );
}
