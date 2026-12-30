import { ProjectSymbol } from "../ProjectSymbol";
import { LaneFloor } from "./LaneFloor";
import { LaneName } from "./LaneName";
import { TallyTotal } from "./TallyTotal";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { TallyLaneState } from "../ballotScene/getBallotSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  lane: TallyLaneState;
  index: number;
  abstainedLabel: string;
  isTotalShown: boolean;
};

/** The row under a lane's floor. */
const ROW = {
  middleY: 482,
  symbolX: 18,
  /** Beside the symbol. Abstentions have none, so theirs starts the row. */
  totalX: 48,
} as const;

function _getNameFit({
  lane,
  index,
}: Readonly<Pick<Props, "lane" | "index">>): TextFitHint {
  return lane.project
    ? {
        slotId: `projects.${index}.label`,
        fieldPath: ["projects", index, "label"],
      }
    : { slotId: "labels.abstained", fieldPath: ["labels", "abstained"] };
}

/**
 * One lane's floor, symbol, count and name. The count is the papers that have
 * landed. It describes preferences, without a winner.
 */
export function ProjectTally({
  lane,
  index,
  abstainedLabel,
  isTotalShown,
}: Readonly<Props>): ReactNode {
  const { project, x, width, count } = lane;
  return (
    <g
      data-tally={project?.id}
      data-total={project ? count : undefined}
      data-abstentions={project ? undefined : count}
    >
      <LaneFloor x={x} width={width} isAbstention={!project} />
      {project ? (
        <ProjectSymbol
          symbol={project.symbol}
          x={x + ROW.symbolX}
          y={ROW.middleY}
        />
      ) : undefined}
      {isTotalShown ? (
        <TallyTotal
          total={count}
          index={index}
          x={x + (project ? ROW.totalX : 0)}
          middleY={ROW.middleY}
          isAbstention={!project}
        />
      ) : undefined}
      <LaneName
        text={project?.label ?? abstainedLabel}
        x={x}
        width={width}
        fit={_getNameFit({ lane, index })}
      />
    </g>
  );
}
