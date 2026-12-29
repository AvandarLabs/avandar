import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getTabX, TAB, WORDS } from "./capacityPlaceHelpers";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

/** Between the title and the first waiting tab. */
const GAP = 18;
/** The widest it gets, so that a long title stays close to its tabs. */
const MOST_WIDTH = 300;

/** What the waiting tabs are, right beside the first of them. */
export function WaitingTitle({ input }: Readonly<{ input: Input }>): ReactNode {
  const x = getTabX(input.existingResources.length) - GAP;
  const room = {
    text: input.copy.pending,
    width: Math.min(MOST_WIDTH, x - WORDS.x),
    maxLines: 8,
    y: TAB.waitingY + 16,
    bottom: TAB.waitingY + TAB.height,
  };
  const type = useFittingType({ step: "xs", rooms: [room] });
  return (
    <PlacedLabel
      {...{ ...room, x, type }}
      anchor="end"
      middle={TAB.waitingY + TAB.height / 2}
      fit={{ slotId: "copy.pending", fieldPath: ["copy", "pending"] }}
    />
  );
}
