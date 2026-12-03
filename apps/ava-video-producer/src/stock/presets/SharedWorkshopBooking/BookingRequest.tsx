import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AgreementTab } from "./AgreementTab";
import { BookingParticipant } from "./BookingParticipant/BookingParticipant";
import { getBookingFromFrame } from "./getBookingFromFrame";
import { OriginalRequest } from "./OriginalRequest";
import { SharedWorkshopCheckedLabel } from "./SharedWorkshopCheckedLabel";
import type { Input } from "./SharedWorkshopBooking.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; index: number; accent: string };
/**
 * A participant moves their request, agrees its tab, then takes one use turn.
 */
export function BookingRequest(props: Readonly<Props>): ReactNode {
  const { input, frame, index, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const request = input.requests[index];
  const scene = getBookingFromFrame({ input, frame, index, motion });
  const label = String(index + 1);
  return (
    <g>
      <OriginalRequest input={input} scene={scene} index={index} />
      <StockRect
        data-request={request.id}
        x={scene.x}
        y={scene.y}
        width={scene.width}
        height={40}
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <g>
        <SharedWorkshopCheckedLabel
          slotId={`requests.${index}.stripNumber`}
          text={label}
          liveX={scene.x + 10}
          liveY={scene.y + 26}
        />
        <SharedWorkshopCheckedLabel
          slotId={`requests.${index}.legendNumber`}
          text={label}
        />
        <SharedWorkshopCheckedLabel
          slotId={`requests.${index}.participant`}
          text={request.participant}
        />
      </g>
      <AgreementTab scene={scene} requestId={request.id} accent={accent} />
      <BookingParticipant {...props} scene={scene} />
    </g>
  );
}
