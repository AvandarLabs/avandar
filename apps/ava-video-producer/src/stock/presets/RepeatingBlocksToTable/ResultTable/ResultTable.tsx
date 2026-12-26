import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { EXTRACTION_CUES } from "../extractionCueHelpers";
import { StageCaption } from "../StageCaption";
import { TableHeads } from "./TableHeads";
import { TableRow } from "./TableRow";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
};

/** The table, first empty and then filled one section after the other. */
export function ResultTable(props: Readonly<Props>): ReactNode {
  const { input, frame, layout, accent } = props;
  return frame < EXTRACTION_CUES.heads ? null : (
    <g data-result-table="">
      <CueFadeIn
        cue={EXTRACTION_CUES.heads}
        last={EXTRACTION_CUES.empty}
        step="reveal"
        frame={frame}
      >
        <StageCaption
          text={input.copy.result}
          room={layout.captions.result}
          step="xs"
          field="result"
        />
        <TableHeads {...{ input, layout, accent }} />
      </CueFadeIn>
      <g data-output-cells="">
        {input.blocks.map(({ id }, blockIndex) => {
          return <TableRow key={id} {...{ ...props, blockIndex }} />;
        })}
      </g>
    </g>
  );
}
