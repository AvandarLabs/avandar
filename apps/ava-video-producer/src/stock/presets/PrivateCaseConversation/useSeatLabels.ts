import { propEq } from "@avandar/utils";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PrivateCaseConversation.schema";

/** A name over someone's head: its text, first baseline and upper edge. */
export type SeatLabel = {
  fitted: StockTextLayout | undefined;
  y: number;
  top: number;
};

/** The two people who stay at the table. */
export type SeatedRole = "participant" | "worker";

/** The highest a name's first baseline may stand. */
const FIRST_Y = 218;
/** Where every name ends, over the heads. */
const LABEL_BOTTOM = 263;
/** The distance of lines a theme that names none gets. */
const DEFAULT_LINE_HEIGHT = 1.3;

function useSeatLabel({
  input,
  role,
}: Readonly<{ input: Input; role: SeatedRole }>): SeatLabel {
  const index = input.people.findIndex(propEq("role", role));
  const { label } = input.people[index];
  const fitted = useLabelInRoom({
    text: label,
    x: CONVERSATION_LAYOUT.seats[role].x,
    y: FIRST_Y,
    width: 210,
    fontSize: 14,
    maxLines: 3,
    anchor: "middle",
    bottom: LABEL_BOTTOM,
    fit: {
      slotId: `people.${index}.label`,
      fieldPath: ["people", index, "label"],
    },
  });
  if (!fitted || !label.trim()) {
    return { fitted, y: FIRST_Y, top: LABEL_BOTTOM };
  }
  const { slot } = fitted;
  const { above, below, numLines } = getLetterReachFromLayout(fitted);
  const lineHeight = slot.role.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const y = LABEL_BOTTOM - below - slot.fontSize * lineHeight * (numLines - 1);
  return { fitted, y, top: y - above };
}

/**
 * The names of the two people at the table. Each stands right over its
 * owner's head and grows upward, so a short name does not float. The speech
 * bubbles stand on whichever name reaches higher.
 */
export function useSeatLabels(input: Input): Record<SeatedRole, SeatLabel> {
  return {
    participant: useSeatLabel({ input, role: "participant" }),
    worker: useSeatLabel({ input, role: "worker" }),
  };
}
