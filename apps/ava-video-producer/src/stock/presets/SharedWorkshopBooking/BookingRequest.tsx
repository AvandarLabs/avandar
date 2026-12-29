import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AgreementTab } from "./AgreementTab";
import { BookingParticipant } from "./BookingParticipant/BookingParticipant";
import { BookingRequestLabels } from "./BookingRequestLabels";
import { getBookingFromFrame } from "./getBookingFromFrame";
import { OriginalRequest } from "./OriginalRequest";
import type { Input } from "./SharedWorkshopBooking.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; index: number; accent: string };
/**
 * A participant moves their request, agrees its tab, then takes one use turn.
 */
export function BookingRequest({
  input,
  frame,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const request = input.requests[index];
  const scene = getBookingFromFrame({ input, frame, index, motion });
  const box = { x: scene.x, y: scene.y, width: scene.width, height: 40 };
  const strokeWidth = scales.stroke(tokens.stroke.default);
  const container = {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius: 0,
    stroke: strokeWidth / 2,
  };
  return (
    <g>
      <OriginalRequest input={input} scene={scene} index={index} />
      <StockRect
        data-request={request.id}
        {...box}
        fill="none"
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <BookingRequestLabels
        {...{ container, index, participant: request.participant }}
      />
      <AgreementTab scene={scene} requestId={request.id} accent={accent} />
      <BookingParticipant
        input={input}
        scene={scene}
        frame={frame}
        index={index}
        accent={accent}
      />
    </g>
  );
}
