import { propEq } from "@avandar/utils";
import { BallotCheckedLabel } from "../BallotCheckedLabel";
import { ProjectSymbol } from "../ProjectSymbol";
import { TallyTotal } from "./TallyTotal";
import type { Input } from "../ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  project: Input["projects"][number] | null;
  index: number;
  columnWidth: number;
  offset: number;
};
/** A project or abstention count describes preferences without a winner. */
export function ProjectTally({
  input,
  project,
  index,
  columnWidth,
  offset,
}: Readonly<Props>): ReactNode {
  const total = input.ballots.filter(
    propEq("projectId", project?.id ?? null),
  ).length;
  const x = 48 + index * columnWidth;
  const labelSlotId = project ? `projects.${index}.label` : "labels.abstained";
  const totalSlotId = project ? `projects.${index}.total` : "abstained.total";
  return (
    <g
      data-tally={project?.id}
      data-total={project ? total : undefined}
      data-abstentions={project ? undefined : total}
    >
      {project ? (
        <ProjectSymbol symbol={project.symbol} x={x + 30} y={191 + offset} />
      ) : undefined}
      <g>
        <BallotCheckedLabel
          slotId={labelSlotId}
          text={project ? project.label : input.labels.abstained}
          y={224 + offset}
        />
      </g>
      {input.showTotals ? (
        <TallyTotal
          slotId={totalSlotId}
          total={total}
          x={x + (project ? 100 : 30)}
          y={200 + offset}
          isAbstention={!project}
        />
      ) : undefined}
    </g>
  );
}
