import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { HANDOVER_LABEL_SIZE } from "./handoverLabels.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; comparing: boolean };
type LabelSlot = [
  x: number,
  y: number,
  width: number,
  bottom: number,
  fontSize: FitTextSize,
  maxLines: number,
];
const LABEL_SLOTS = {
  caption: [40, 34, 880, 56, 16, 2],
  delivery: [40, 66, 287, 92, 14, 3],
  recipient: [440, 66, 240, 92, 14, 3],
  shelf: [40, 123, 286, 145, HANDOVER_LABEL_SIZE, 3],
  basket: [484, 109, 190, 133, HANDOVER_LABEL_SIZE, 5],
} satisfies Record<string, LabelSlot>;

/** Labels each location, switching the shelf from offered to retained goods. */
export function HandoverLabels({
  input,
  comparing,
}: Readonly<Props>): ReactNode {
  const { receiptLabels, participantLabels } = input;
  const shelf = comparing ? "retained" : "offered";
  const fields: Array<[keyof typeof LABEL_SLOTS, string, string]> = [
    ["caption", "scenarioCaption", input.scenarioCaption],
    [
      "delivery",
      "participantLabels.deliveryTeam",
      participantLabels.deliveryTeam,
    ],
    ["recipient", "participantLabels.recipient", participantLabels.recipient],
    ["shelf", `receiptLabels.${shelf}`, receiptLabels[shelf]],
    ["basket", "receiptLabels.selected", receiptLabels.selected],
  ];
  return fields.map(([slot, slotId, text]) => {
    const [x, y, width, bottom, fontSize, maxLines] = LABEL_SLOTS[slot];
    return (
      <LabelInRoom
        key={slot}
        fit={{ slotId, fieldPath: slotId.split(".") }}
        {...{ text, x, y, width, bottom, fontSize, maxLines }}
      />
    );
  });
}
