import {
  EXTRACTION_CUES,
  getFieldTurn,
  getSectionTurn,
} from "../extractionCueHelpers";
import { LitBox } from "../LitBox";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
};

/**
 * The light behind the words of a section that appear in their cell right
 * now. It is a mark of its own, so the section's text stays as it is.
 */
export function LitSource({
  input: { blocks, fields },
  frame,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const pairs = blocks.flatMap((block, blockIndex) => {
    const turn = getSectionTurn({
      index: blockIndex,
      numBlocks: blocks.length,
    });
    return fields.map(({ id }, fieldIndex) => {
      return {
        key: `${block.id}:${id}`,
        blockIndex,
        room: layout.rows[blockIndex].lines[fieldIndex].value,
        ...getFieldTurn({ turn, index: fieldIndex, numFields: fields.length }),
      };
    });
  });
  const lit =
    layout.isTraveling || frame < EXTRACTION_CUES.filling
      ? undefined
      : pairs.find(({ last }) => {
          return frame < last + 1;
        });
  return lit ? (
    <LitBox
      data-lit-source={lit.key}
      room={lit.room}
      blockIndex={lit.blockIndex}
      accent={accent}
    />
  ) : null;
}
