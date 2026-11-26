import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BookingRequest } from "./BookingRequest";
import { getSharedWorkshopBookingTextSlots } from "./getSharedWorkshopBookingTextSlots/getSharedWorkshopBookingTextSlots";
import { SharedMachine } from "./SharedMachine";
import { WorkshopCaptions } from "./WorkshopCaptions";
import { WorkshopTimeRuler } from "./WorkshopTimeRuler";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedWorkshopBooking.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Negotiated requests share one machine and retain unresolved authored choices.
 */
export function SharedWorkshopBooking({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getSharedWorkshopBookingTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <WorkshopCaptions input={input} />
        <WorkshopTimeRuler input={input} />{" "}
        <SharedMachine input={input} accent={accent} />
        {input.requests.map((request, index) => {
          return (
            <BookingRequest
              key={request.id}
              input={input}
              frame={frame}
              index={index}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
