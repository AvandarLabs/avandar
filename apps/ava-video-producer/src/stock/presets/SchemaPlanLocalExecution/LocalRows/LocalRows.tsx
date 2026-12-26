import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_FRAMES, PLAN_CUES } from "../planCues.constants";
import { PLAN_ROWS } from "../planLayout.constants";
import { LocalRow } from "./LocalRow";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

const HEADING = { y: 312, bottom: 338, width: 230, maxLines: 2 };

/** When the pass, which takes as long for any number of rows, gets to one. */
function _getRowCue({
  index,
  numRows,
}: Readonly<{ index: number; numRows: number }>): number {
  const { cue, last } = PLAN_CUES.mark;
  const lastCue = last - MARK_FRAMES;
  return Math.round(cue + (index * (lastCue - cue)) / (numRows - 1));
}

/** The device's own table. No row and no value of it ever leaves its place. */
export function LocalRows({
  input: { columns, request, rows, showRows },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const headings = (["category", "measure"] as const).map((field) => {
    return { ...HEADING, x: PLAN_ROWS[field], text: columns[field], field };
  });
  const type = useRoomyType({ step: "md", rooms: headings });
  return (
    <g data-local-table="true">
      {headings.map(({ field, ...heading }) => {
        const fit = {
          slotId: `columns.${field}`,
          fieldPath: ["columns", field],
        };
        return (
          <RoomyLabel
            key={field}
            {...{ ...heading, type, fit }}
            card="surface"
          />
        );
      })}
      {rows.map((row, index) => {
        const cue = _getRowCue({ index, numRows: rows.length });
        const progress = getCueProgress({
          ...{ frame, cue },
          last: cue + MARK_FRAMES,
          frames: motion.scale(MARK_FRAMES),
          easing: motion.reveal.easing,
        });
        return (
          <LocalRow
            key={row.id}
            {...{ row, index, showRows, progress, accent }}
            isSelected={row.category === request.selectedCategory}
          />
        );
      })}
    </g>
  );
}
