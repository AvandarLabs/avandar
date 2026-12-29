import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CohortRow } from "./CohortRow";
import { getIntroOpacity } from "./getIntroOpacity";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ColumnCues } from "./getCohortSchedule";
import type { ReactNode } from "react";

type Props = {
  /** The graphic on the page. */
  graphicId: string;
  input: Input;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

/** Everyone's row, coming in from the top. */
export function CohortRows({
  graphicId,
  input,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { participants } = input;
  const numItems = participants.length;
  return participants.map(({ id }, index) => {
    return (
      <g
        key={id}
        data-participant={id}
        opacity={getIntroOpacity({ frame, index, numItems, motion })}
      >
        <CohortRow
          id={graphicId}
          row={index}
          {...{ input, frame, accent, schedule }}
        />
      </g>
    );
  });
}
