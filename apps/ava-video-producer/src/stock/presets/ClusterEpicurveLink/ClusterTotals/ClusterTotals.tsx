import { BracketShape } from "../BracketShape";
import { CLUSTER_CUES } from "../clusterCues.constants";
import { CHART, MAP, TOTALS } from "../clusterPlaces.constants";
import { GrowingLabel } from "../GrowingLabel";
import { TotalFigure } from "./TotalFigure";
import { useTotalTypes } from "./useTotalTypes";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { Total } from "./clusterTotals.types";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The bracket beside the words of the group it stands for. */
const SIGN = {
  edges: { left: MAP.x + 1, right: MAP.x + 17, top: 487, bottom: 503 },
  reach: 5,
  /** From the left edge of the map to the words. */
  room: 30,
};
/** Where the first total ends, and the other one: before the unknown days. */
const RIGHT = { selected: 298, total: 634 };

function _getTotals({ copy, cases, investigationCaseIds }: Input): Total[] {
  return [
    {
      id: "selected",
      words: copy.selected,
      value: investigationCaseIds.length,
      x: MAP.x,
      wordsX: MAP.x + SIGN.room,
      right: RIGHT.selected,
      countedField: "investigationCaseIds",
    },
    {
      id: "total",
      words: copy.total,
      value: cases.length,
      x: CHART.x,
      wordsX: CHART.x,
      right: RIGHT.total,
      countedField: "cases",
    },
  ];
}

/** How many cases are investigated, and how many there are. */
export function ClusterTotals({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { unit } = input.copy;
  const totals = _getTotals(input);
  const types = useTotalTypes({ totals, unit });
  return frame < CLUSTER_CUES.totals ? null : (
    <g>
      <g data-bracket-key>
        <BracketShape edges={SIGN.edges} reach={SIGN.reach} accent={accent} />
      </g>
      {totals.map((total) => {
        const { id, words, wordsX, right } = total;
        return (
          <g key={id} data-total={id}>
            <GrowingLabel
              text={words}
              type={types.words}
              x={wordsX}
              y={TOTALS.wordsTop}
              restY={TOTALS.wordsY}
              width={right - wordsX}
              maxLines={TOTALS.wordLines}
              bottom={TOTALS.wordsBottom}
              grows="up"
              fit={{ slotId: `copy.${id}`, fieldPath: ["copy", id] }}
            />
            <TotalFigure {...{ total, unit, types }} />
          </g>
        );
      })}
    </g>
  );
}
