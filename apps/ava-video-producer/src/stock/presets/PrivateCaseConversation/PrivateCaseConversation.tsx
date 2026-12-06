import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationFurniture } from "./ConversationFurniture";
import { ConversationPartition } from "./ConversationPartition/ConversationPartition";
import { ConversationPeople } from "./ConversationPeople";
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
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(20);
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "copy.example", fieldPath: ["copy", "example"] },
          { slotId: "requestLabel", fieldPath: ["requestLabel"] },
          {
            slotId: "roomLabels.meeting",
            fieldPath: ["roomLabels", "meeting"],
            container: {
              left: 48,
              top: 150,
              width: 550,
              height: 380,
              radius,
              stroke: 0.5,
            },
          },
          { slotId: "copy.hold", fieldPath: ["copy", "hold"] },
        ]}
        labels={[
          [input.copy.example, 48, 38, 864, 18, 1],
          [input.requestLabel, 70, 96, 510, 16, 3],
          [input.roomLabels.meeting, 70, 173, 500, 14, 2],
          [input.copy.hold, 48, 551, 864, 18, 2],
        ]}
      />
      <ConversationFurniture />
      <ConversationPartition frame={frame} partition={input.partition} />
      <ConversationPeople frame={frame} input={input} accent={accent} />
    </g>
  );
}
