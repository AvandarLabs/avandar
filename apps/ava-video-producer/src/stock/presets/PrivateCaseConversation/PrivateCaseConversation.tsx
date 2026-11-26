import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationFurniture } from "./ConversationFurniture";
import { ConversationPartition } from "./ConversationPartition/ConversationPartition";
import { ConversationPeople } from "./ConversationPeople";
import { getPrivateCaseConversationTextSlots } from "./getPrivateCaseConversationTextSlots/getPrivateCaseConversationTextSlots";
import { PrivateCaseCheckedLabel } from "./PrivateCaseCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** The supporter waits nearby after a participant requests privacy. */
export function PrivateCaseConversation({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getPrivateCaseConversationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g>
          <PrivateCaseCheckedLabel
            slotId="copy.example"
            text={input.copy.example}
          />
          <PrivateCaseCheckedLabel
            slotId="requestLabel"
            text={input.requestLabel}
          />
          <PrivateCaseCheckedLabel
            slotId="roomLabels.meeting"
            text={input.roomLabels.meeting}
          />
          <PrivateCaseCheckedLabel slotId="copy.hold" text={input.copy.hold} />
        </g>
        <ConversationFurniture />
        <ConversationPartition frame={frame} partition={input.partition} />
        <ConversationPeople frame={frame} input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
