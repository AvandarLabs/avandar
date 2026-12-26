import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = { input: Input };

function _getLabels(input: Input): ComponentProps<typeof LabelSlots>["labels"] {
  const { receiptLabels, participantLabels } = input;
  return [
    [input.scenarioCaption, 40, 30, 880, 16, 2],
    [participantLabels.deliveryTeam, 40, 76, 290, 14, 3],
    [participantLabels.recipient, 430, 76, 260, 14, 3],
    [receiptLabels.offered, 40, 130, 290, 12, 3],
    [receiptLabels.selected, 500, 130, 190, 12, 3],
    [receiptLabels.retained, 40, 508, 300, 12, 3],
    [receiptLabels.teamCopy, 40, 563, 300, 12, 3],
    [receiptLabels.recipientCopy, 510, 575, 410, 12, 2],
  ];
}
/**
 * Participant and quantity labels stay outside the physical counting corridor.
 */
export function HandoverLabels({ input }: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      labels={_getLabels(input)}
      fits={HANDOVER_FIELDS.map((slotId) => {
        return { slotId, fieldPath: slotId.split(".") };
      })}
    />
  );
}

const HANDOVER_FIELDS = [
  "scenarioCaption",
  "participantLabels.deliveryTeam",
  "participantLabels.recipient",
  "receiptLabels.offered",
  "receiptLabels.selected",
  "receiptLabels.retained",
  "receiptLabels.teamCopy",
  "receiptLabels.recipientCopy",
];
