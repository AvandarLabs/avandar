import { FitText } from "../../primitives/FitText/FitText";
import { type FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PracticeToWorkSample.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
type Slot = [
  slotId: string,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
  color?: string,
];

function _getPracticeWorkpiece(label: string): Slot {
  return ["workpieces.practiceLabel", label, 100, 520, 300, 16, 3];
}

function _getPracticeSlots({
  input,
  frame,
  captionColor,
}: Readonly<{ input: Input; frame: number; captionColor: string }>): Slot[] {
  const labels: Slot[] = [
    ["task.instruction", input.task.instruction, 48, 38, 864, 20, 1],
    [
      "settingLabels.practice",
      input.settingLabels.practice,
      48,
      91,
      390,
      16,
      3,
    ],
    [
      "settingLabels.application",
      input.settingLabels.application,
      510,
      91,
      390,
      16,
      3,
    ],
    [
      "workpieces.applicationLabel",
      input.workpieces.applicationLabel,
      590,
      520,
      300,
      16,
      3,
    ],
    ["caption", input.caption, 48, 589, 864, 12, 1, captionColor],
  ];
  return input.showFirstArtifactAtHold || frame < 112
    ? [...labels, _getPracticeWorkpiece(input.workpieces.practiceLabel)]
    : labels;
}
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function PracticeLabels({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = _getPracticeSlots({
    input,
    frame,
    captionColor: tokens.color.inactive,
  });
  return (
    <g>
      {slots.map(([slotId, text, x, y, width, fontSize, maxLines, color]) => {
        return (
          <FitText
            key={`${x}:${y}`}
            fit={{ slotId, fieldPath: slotId.split(".") }}
            {...{ text, x, y, width, fontSize, maxLines, color }}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
    </g>
  );
}
