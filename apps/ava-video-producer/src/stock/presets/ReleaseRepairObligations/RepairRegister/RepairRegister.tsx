import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import { RepairRegisterRegisterIssue } from "./RepairRegisterRegisterIssue";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  artifactX: number;
};

/**
 * Open follow-ups unfold into keyed owner and due entries without resolution.
 */
export function RepairRegister(props: Readonly<Props>): ReactNode {
  const { input, frame, accent, artifactX } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const registerSlot = useStockWrappedTextSlot("labels.register");
  const followUps = getVisibleReleaseIssueRowsFromInput(input).filter(
    ({ issue }) => {
      return issue.state === "open" && issue.releaseRole === "follow-up";
    },
  );
  return (
    <g>
      <g opacity={motion.reveal(frame, 12)}>
        <LabelSlots
          labels={[[input.labels.register, 60, 414, 840, 12, 2]]}
          slotContexts={[registerSlot]}
        />
      </g>
      {frame > 41
        ? followUps.map(({ issue, y, ordinal }, index) => {
            const unfold = motion.ramp(
              frame,
              41 + index * motion.stagger.list,
              motion.scale(43),
            );
            return (
              <RepairRegisterRegisterIssue
                key={issue.id}
                {...{ input, frame, accent, artifactX, motion, followUps }}
                {...{ issue, y, ordinal, index, unfold }}
              />
            );
          })
        : undefined}
    </g>
  );
}
