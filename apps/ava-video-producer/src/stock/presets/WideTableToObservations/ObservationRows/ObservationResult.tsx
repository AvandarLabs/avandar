import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getRowRoom } from "../getRowRoom";
import { getMissingTally } from "../measuredCellHelpers";
import { OBSERVATION_CUES } from "../observationCues";
import { StageCaption } from "../StageCaption";
import { TableCard } from "../TableCard";
import { MissingCount } from "./MissingCount";
import { ObservationRow } from "./ObservationRow";
import { ResultHeads } from "./ResultHeads";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cells: readonly MeasuredCell[];
  layout: ObservationLayout;
  accent: string;
};

/**
 * The result: first its heads over an empty body, then a row for each cell,
 * and the count of missing cells right under the last row.
 */
export function ObservationResult(props: Readonly<Props>): ReactNode {
  const { input, frame, cells, layout, accent } = props;
  const { result, ready, count } = OBSERVATION_CUES;
  const tally = getMissingTally({ cells, frame });
  const rows = cells.filter(({ isOmitted }) => {
    return !isOmitted;
  });
  // The first row takes the place of the empty body, once it is complete.
  const isEmpty = rows.length === 0 || frame < rows[0].turn.last;
  return frame < result ? null : (
    <g data-result="" data-kept={tally.kept} data-omitted={tally.omitted}>
      <CueFadeIn cue={result} last={ready} step="reveal" frame={frame}>
        <StageCaption
          text={input.copy.result}
          room={layout.captions.result}
          step="md"
          fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
        />
        <ResultHeads {...{ layout, accent }} />
        {isEmpty ? (
          <TableCard
            data-empty-result=""
            room={getRowRoom({ layout, rowIndex: 0 })}
            tone="empty"
            accent={accent}
          />
        ) : undefined}
      </CueFadeIn>
      {rows.map((cell) => {
        return <ObservationRow key={cell.key} {...{ ...props, cell }} />;
      })}
      {frame < count ? undefined : (
        <MissingCount
          {...{ tally, layout }}
          numRows={Math.max(1, rows.length)}
        />
      )}
    </g>
  );
}
