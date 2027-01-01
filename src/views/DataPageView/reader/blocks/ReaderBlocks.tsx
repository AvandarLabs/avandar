import { ReaderBlock } from "./ReaderBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { NumberPlace } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import type { ReactNode } from "react";

type Props = {
  blocks: readonly DataPageDocument.Block[];
  isOnPage?: boolean;
  numberPlaces?: ReadonlyMap<string, NumberPlace>;
};

/** Draws an ordered list of reader blocks without adding a wrapper. */
export function ReaderBlocks({
  blocks,
  isOnPage,
  numberPlaces,
}: Readonly<Props>): ReactNode {
  return blocks.map((block) => {
    return block.type === "unknown" ? null : (
      <ReaderBlock
        key={block.id}
        block={block}
        isOnPage={isOnPage}
        numberPlace={numberPlaces?.get(block.id)}
      />
    );
  });
}
