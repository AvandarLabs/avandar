import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PracticeCheckedLabel } from "./PracticeCheckedLabel";
import type { Input } from "./PracticeToWorkSample.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function PracticeLabels({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const entries: ReadonlyArray<Readonly<{ slotId: string; color?: string }>> = [
    { slotId: "task.instruction" },
    { slotId: "settingLabels.practice" },
    { slotId: "settingLabels.application" },
    { slotId: "workpieces.applicationLabel" },
    { slotId: "caption", color: tokens.color.inactive },
    ...(input.showFirstArtifactAtHold || frame < 112
      ? [{ slotId: "workpieces.practiceLabel" }]
      : []),
  ];
  return (
    <g>
      {entries.map(({ slotId, color }) => {
        return (
          <PracticeCheckedLabel key={slotId} slotId={slotId} color={color} />
        );
      })}
    </g>
  );
}
