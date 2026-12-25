import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ExecutionLiteral } from "./ExecutionLiteral";
import { usePanelContainer } from "./usePanelContainer";
import type { ReactNode } from "react";

type Props = { category: string };

const PLACE = { x: 360, y: 285, room: 200 };
/** The sign before the category, and its room. */
const SIGN = { text: "=", y: PLACE.y, bottom: 288, width: 14, maxLines: 1 };
const SIGN_X = 345;

/** The exact category that a row had to equal to be part of the sum. */
export function LocalResultCategory({ category }: Readonly<Props>): ReactNode {
  const container = usePanelContainer("local");
  const ink = useCardInk("surface");
  const type = useRoomyType({ step: "xs", rooms: [SIGN] });
  const fieldPath = ["request", "selectedCategory"];
  return (
    <>
      <RoomyLabel
        {...SIGN}
        x={SIGN_X}
        type={type}
        card="surface"
        fit={{ slotId: "result.equals", fieldPath, container }}
      />
      <ExecutionLiteral
        {...PLACE}
        value={category}
        color={ink}
        fit={{ slotId: "result.category", fieldPath, container }}
      />
    </>
  );
}
