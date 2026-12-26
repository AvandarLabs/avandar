import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { ExecutionLiteral } from "./ExecutionLiteral";
import { LocalResultSign } from "./LocalResultSign";
import { usePanelContainer } from "./usePanelContainer";
import type { ReactNode } from "react";

type Props = { category: string };

const PLACE = { x: 360, y: 285, room: 200 };

/** The exact category that a row had to equal to be part of the sum. */
export function LocalResultCategory({ category }: Readonly<Props>): ReactNode {
  const container = usePanelContainer("local");
  const ink = useCardInk("surface");
  const fieldPath = ["request", "selectedCategory"];
  return (
    <>
      <LocalResultSign y={PLACE.y} color={ink} />
      <ExecutionLiteral
        {...PLACE}
        value={category}
        color={ink}
        fit={{ slotId: "result.category", fieldPath, container }}
      />
    </>
  );
}
