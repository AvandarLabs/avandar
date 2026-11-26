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

const HEADER_SLOT_IDS = [
  "copy.example",
  "requestLabel",
  "roomLabels.meeting",
  "copy.hold",
] as const;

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
          {HEADER_SLOT_IDS.map((slotId) => {
            return <PrivateCaseCheckedLabel key={slotId} slotId={slotId} />;
          })}
        </g>
        <ConversationFurniture />
        <ConversationPartition frame={frame} partition={input.partition} />
        <ConversationPeople frame={frame} input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
