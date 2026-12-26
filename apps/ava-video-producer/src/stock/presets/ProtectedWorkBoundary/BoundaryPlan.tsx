import { propEq } from "@avandar/utils";
import { BlockAnswer } from "./PlanBlock/BlockAnswer";
import { PlanBlock } from "./PlanBlock/PlanBlock";
import { ProtectedBoundaryPattern } from "./ProtectedBoundaryPattern";
import { useCaptionRows } from "./useCaptionRows";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  /** The identity of the graphic on its page. */
  id: string;
  type: RoomyType;
};

/** The finite row of blocks. None of them ever moves or changes. */
export function BoundaryPlan({
  frame,
  input,
  accent,
  id,
  type,
}: Readonly<Props>): ReactNode {
  const { slots, request, protectedPattern: pattern } = input;
  const rows = useCaptionRows({ input, type });
  const patternId = `${id}-protected`;
  const { requestedSlotId } = request;
  return (
    <>
      <ProtectedBoundaryPattern id={patternId} pattern={pattern} />
      {slots.map((slot, index) => {
        return (
          <PlanBlock
            key={slot.id}
            {...{ frame, input, index, accent, patternId, type, rows }}
          />
        );
      })}
      <BlockAnswer
        frame={frame}
        id={requestedSlotId}
        index={slots.findIndex(propEq("id", requestedSlotId))}
        numBlocks={slots.length}
        accent={accent}
      />
    </>
  );
}
