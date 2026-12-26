import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ProjectSymbol } from "../ProjectSymbol";
import { TallyTotal } from "./TallyTotal";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  project: Input["projects"][number] | null;
  index: number;
  columnWidth: number;
  offset: number;
};
function _getTallyLabelFit({
  project,
  index,
}: Readonly<{ project: Props["project"]; index: number }>): TextFitHint {
  return project
    ? {
        slotId: `projects.${index}.label`,
        fieldPath: ["projects", index, "label"],
      }
    : { slotId: "labels.abstained", fieldPath: ["labels", "abstained"] };
}

/** A project or abstention count describes preferences without a winner. */
export function ProjectTally(props: Readonly<Props>): ReactNode {
  const { input, project, index, columnWidth, offset } = props;
  const total = input.ballots.filter(
    propEq("projectId", project?.id ?? null),
  ).length;
  const x = 48 + index * columnWidth;
  return (
    <g
      data-tally={project?.id}
      data-total={project ? total : undefined}
      data-abstentions={project ? undefined : total}
    >
      {project ? (
        <ProjectSymbol symbol={project.symbol} x={x + 30} y={191 + offset} />
      ) : undefined}
      <LabelSlots
        fits={[_getTallyLabelFit({ project, index })]}
        labels={[
          [
            project?.label ?? input.labels.abstained,
            x,
            224 + offset,
            columnWidth - 16,
            14,
            4,
          ],
        ]}
      />
      {input.showTotals ? (
        <TallyTotal
          total={total}
          index={index}
          x={x + (project ? 100 : 30)}
          y={200 + offset}
          isAbstention={!project}
        />
      ) : undefined}
    </g>
  );
}
