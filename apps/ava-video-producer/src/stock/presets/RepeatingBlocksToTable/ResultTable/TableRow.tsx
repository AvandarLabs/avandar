import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXTRACTION_CUES } from "../extractionCueHelpers";
import { NameRule } from "../NameRule";
import { NumberedName } from "../NumberedName";
import { useSectionColor } from "../useSectionColor";
import { RowCell } from "./RowCell";
import { TableCard } from "./TableCard";
import type { TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
  blockIndex: number;
};

/** Frames from one row to the next, before the theme's stagger. */
const ROW_STAGGER = 3;
/** Frames the last row has to appear in, whatever the theme's stagger is. */
const LEAST_FRAMES = 10;

/** A section's row: its name on the left, then a cell for each field. */
export function TableRow(props: Readonly<Props>): ReactNode {
  const { input, frame, layout, accent, blockIndex } = props;
  const { scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const color = useSectionColor({ blockIndex, accent });
  const { rows, table, fontSize } = layout;
  const { top, bottom, middle, name } = rows[blockIndex];
  const cue = getStepCue({
    cue: EXTRACTION_CUES.rows,
    end: EXTRACTION_CUES.empty,
    index: blockIndex,
    numSteps: input.blocks.length,
    needed: LEAST_FRAMES,
    stagger: scaleStagger(ROW_STAGGER),
  });
  return (
    <CueFadeIn
      data-output-block={input.blocks[blockIndex].id}
      last={EXTRACTION_CUES.empty}
      step="reveal"
      {...{ frame, cue }}
    >
      <TableCard
        data-row-name={input.blocks[blockIndex].id}
        x={table.left}
        width={table.nameWidth}
        tone="elevated"
        {...{ top, bottom, accent }}
      />
      <NameRule x={table.left} height={fontSize} {...{ middle, color }} />
      <NumberedName
        room={name}
        place="row"
        card="elevated"
        {...{ input, layout, blockIndex }}
      />
      {input.fields.map(({ id }, fieldIndex) => {
        return <RowCell key={id} {...{ ...props, fieldIndex }} />;
      })}
    </CueFadeIn>
  );
}
