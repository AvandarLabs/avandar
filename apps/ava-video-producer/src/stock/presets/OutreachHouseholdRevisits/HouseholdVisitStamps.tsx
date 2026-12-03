import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = {
  householdId: string;
  x: number;
  y: number;
  accent: string;
  events: Input["visits"];
};

/** Renders visit outcome circles inside one home footprint when enabled. */
export function HouseholdVisitStamps({
  householdId,
  x,
  y,
  accent,
  events,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      {events.map((event, eventIndex) => {
        return (
          <circle
            key={eventIndex}
            data-visit-stamp={householdId}
            cx={x - 10 + eventIndex * 10}
            cy={y + 14}
            r={3}
            fill={event.contacted ? accent : tokens.color.highlight}
          />
        );
      })}
    </>
  );
}
