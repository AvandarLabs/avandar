import { CoordinateRows } from "./CoordinateRows/CoordinateRows";
import { TriageHeadings } from "./TriageHeadings";
import { TriageMap } from "./TriageMap/TriageMap";
import { TriageTokens } from "./TriageTokens/TriageTokens";
import { TriageTotal } from "./TriageTotal/TriageTotal";
import { TriageTrays } from "./TriageTrays/TriageTrays";
import { useCoordinateTriage } from "./useCoordinateTriage";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Every supplied row ends in one place: on the map, or in the tray that says
 * why not. The tallies add up to all rows.
 */
export function CoordinateQualityTriage({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { labels, copy, showValues } = input;
  const triage = useCoordinateTriage({ rows: input.rows, frame });
  const { rows, tallies } = triage;
  return (
    <g>
      <TriageHeadings copy={copy} />
      <TriageMap
        label={labels.plotted}
        numOutcomeRows={tallies.plotted}
        numRows={rows.length}
      />
      <TriageTrays triage={triage} labels={labels} />
      <TriageTotal label={labels.total} count={rows.length} />
      <CoordinateRows {...{ rows, frame, accent }} hasValues={showValues} />
      <TriageTokens {...{ rows, frame, accent }} />
    </g>
  );
}
