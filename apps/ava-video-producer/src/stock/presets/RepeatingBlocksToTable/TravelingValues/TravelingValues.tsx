import { EXTRACTION_CUES, getSectionTurn } from "../extractionCueHelpers";
import { TravelingValue } from "./TravelingValue";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
};

/** The values of the one section that has its turn, on their way to its row. */
export function TravelingValues(props: Readonly<Props>): ReactNode {
  const { input, frame, layout } = props;
  const numBlocks = input.blocks.length;
  const turns = input.blocks.map((_, index) => {
    return getSectionTurn({ index, numBlocks });
  });
  const blockIndex = turns.findIndex(({ from, last }) => {
    return frame >= from && frame < last;
  });
  return !layout.isTraveling ||
    frame < EXTRACTION_CUES.filling ||
    blockIndex < 0 ? null : (
    <g data-travelers="">
      {input.fields.map(({ id }, fieldIndex) => {
        return (
          <TravelingValue
            key={id}
            turn={turns[blockIndex]}
            {...{ ...props, blockIndex, fieldIndex }}
          />
        );
      })}
    </g>
  );
}
