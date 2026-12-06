import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  events: Input["visits"];
  x: number;
  y: number;
  accent: string;
};

/** Paints the visit marks in event order with contact-specific fill. */
export function HouseholdVisitStamps({
  id,
  events,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return events.map((event, eventIndex) => {
    return (
      <circle
        key={eventIndex}
        data-visit-stamp={id}
        cx={x - 10 + eventIndex * 10}
        cy={y + 14}
        r={3}
        fill={event.contacted ? accent : highlight}
      />
    );
  });
}
