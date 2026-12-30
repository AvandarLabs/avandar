import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getCellFromFieldId } from "../getCellFromFieldId";
import { getTypeMetrics } from "../layout/layout.constants";
import { TravelingCard } from "./TravelingCard";
import { TravelingWords } from "./TravelingWords";
import { useWayPosition } from "./useWayPosition";
import type { Turn } from "../extractionCueHelpers";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
  blockIndex: number;
  fieldIndex: number;
  /** The frames its section has. It lands on the last one. */
  turn: Turn;
};

/** Frames in which it can be seen in full, whatever the theme's motion is. */
const APPEAR_FRAMES = 3;

/** A copy of a value on its way, with the name of the section it is from. */
export function TravelingValue({
  frame,
  accent,
  turn,
  ...props
}: Readonly<Props>): ReactNode {
  const { input, layout, blockIndex, fieldIndex } = props;
  const row = layout.rows[blockIndex];
  const { half, gap } = getTypeMetrics(layout.fontSize);
  const { x, y } = useWayPosition({ frame, turn, fieldIndex, row });
  const { id } = input.fields[fieldIndex];
  const { isMissing } = getCellFromFieldId({ input, blockIndex, fieldId: id });
  const key = `${input.blocks[blockIndex].id}:${id}`;
  const room = {
    x,
    width: row.cells[fieldIndex].width + gap + row.tag.width,
    top: y - half,
    bottom: y + half,
  };
  return (
    <CueFadeIn
      data-traveling-value={key}
      cue={turn.from}
      last={turn.from + APPEAR_FRAMES}
      step="press"
      frame={frame}
    >
      <TravelingCard
        data-traveler={key}
        {...{ room, accent, blockIndex, isMissing }}
      />
      <TravelingWords {...props} room={room} />
    </CueFadeIn>
  );
}
