import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEADING_COLUMNS } from "./ballotCopy/ballotCopy.constants";
import { getTallyHeadingLayout } from "./ballotCopy/getTallyHeadingLayout";
import { BallotText } from "./BallotText";
import { ProjectChoices } from "./ProjectChoices";
import type { Input } from "./ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "projects" | "labels" | "closingNote">;

/** The headings of the scene, which stand still from first to last. */
export function BallotCopy({
  projects,
  labels,
  closingNote,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { tallyY, unitY, lineHeight } = getTallyHeadingLayout({ labels, role });
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "labels.example", fieldPath: ["labels", "example"] },
          { slotId: "closingNote", fieldPath: ["closingNote"] },
        ]}
        labels={[
          [labels.example, 48, 28, 864, 16, 1],
          [closingNote, 48, 590, 864, 16, 1],
        ]}
      />
      <ProjectChoices projects={projects} heading={labels.choices} />
      <BallotText
        {...HEADING_COLUMNS.tally}
        text={labels.tally}
        y={tallyY}
        lineHeight={lineHeight}
        fit={{ slotId: "labels.tally", fieldPath: ["labels", "tally"] }}
      />
      <BallotText
        {...HEADING_COLUMNS.unit}
        text={labels.unit}
        y={unitY}
        lineHeight={lineHeight}
        fit={{ slotId: "labels.unit", fieldPath: ["labels", "unit"] }}
      />
    </g>
  );
}
