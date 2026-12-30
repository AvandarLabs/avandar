import { GUTTER, STAGE } from "../layout/layout.constants";
import { NameRule } from "../NameRule";
import { NumberedName } from "../NumberedName";
import { useSectionColor } from "../useSectionColor";
import { SourceLine } from "./SourceLine";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: TableLayout;
  accent: string;
  blockIndex: number;
};

/** One section: its name, and a line for each field in one shared order. */
export function SourceSection(props: Readonly<Props>): ReactNode {
  const { input, layout, accent, blockIndex } = props;
  const { heading, middle } = layout.rows[blockIndex];
  const color = useSectionColor({ blockIndex, accent });
  return (
    <g data-source-section={input.blocks[blockIndex].id}>
      <NameRule
        x={STAGE.left - GUTTER / 2}
        height={layout.fontSize}
        {...{ middle, color }}
      />
      <NumberedName
        room={heading}
        place="section"
        {...{ input, layout, blockIndex }}
      />
      {input.fields.map(({ id }, fieldIndex) => {
        return <SourceLine key={id} {...{ ...props, fieldIndex }} />;
      })}
    </g>
  );
}
