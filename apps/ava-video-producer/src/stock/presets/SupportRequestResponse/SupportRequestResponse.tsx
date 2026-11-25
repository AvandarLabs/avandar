import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSupportRequestResponseTextSlots } from "./getSupportRequestResponseTextSlots/getSupportRequestResponseTextSlots";
import { SupportCheckedSlot } from "./SupportCheckedSlot";
import { SupportParticipants } from "./SupportParticipants/SupportParticipants";
import { SupportWords } from "./SupportWords/SupportWords";
import { SupportWorktable } from "./SupportWorktable/SupportWorktable";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SupportRequestResponse.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * An authored reply changes participation without transferring task ownership.
 */
export function SupportRequestResponse({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getSupportRequestResponseTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SupportWords input={input} frame={frame} />
        <SupportWorktable input={input} frame={frame} accent={accent} />
        <SupportParticipants input={input} frame={frame} accent={accent} />
        <g opacity={motion.reveal(frame, 12)}>
          <CheckedLabels
            slots={slots}
            ids={["people.requester", "labels.ownedBy", "labels.open"]}
          />
        </g>
        <g opacity={motion.ramp(frame, 131, motion.whip)}>
          {input.response.state === "joins" ? (
            <SupportCheckedSlot slotId="labels.shared" />
          ) : undefined}
        </g>
        <SupportCheckedSlot slotId="labels.example" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
