import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { JoinHeadings } from "./JoinHeadings";
import { JoinRow } from "./JoinRow";
import type { Input } from "./KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  input: Input;
};

/** Renders the join title and left rows in authored paint order. */
export function JoinTitleAndLeftRows({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const titleSlot = useStockWrappedTextSlot("labels.title");
  return (
    <>
      <FitText
        slotContext={titleSlot}
        text={input.labels.title}
        x={44}
        y={52}
        width={872}
        fontSize={24}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <JoinHeadings frame={frame} input={input} />
      {input.leftRows.map((row, index) => {
        return (
          <JoinRow
            key={row.key}
            frame={frame}
            accent={accent}
            input={input}
            row={row}
            index={index}
            side="left"
          />
        );
      })}
    </>
  );
}
