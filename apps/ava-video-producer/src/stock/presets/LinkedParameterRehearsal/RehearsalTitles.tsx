import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPhaseTitleFromFrame } from "./getRehearsalStateFromInputAndFrame";
import type { Input } from "./LinkedParameterRehearsal.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
};

const COLUMN = { x: 64, width: 832 };
const CONTEXT = {
  ...COLUMN,
  y: 48,
  bottom: 82,
  fontSize: 14,
  maxLines: 2,
} as const;
const PHASE = {
  ...COLUMN,
  y: 102,
  bottom: 127,
  fontSize: 18,
  maxLines: 2,
} as const;

/** What the example is, and what is being done to it at the moment. */
export function RehearsalTitles({
  frame,
  input: { contextLabel, phaseLabels },
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const title = getPhaseTitleFromFrame({ frame, motion });
  return (
    <>
      <LabelInRoom
        text={contextLabel}
        fit={{ slotId: "contextLabel", fieldPath: ["contextLabel"] }}
        {...CONTEXT}
        color={color.textMuted}
      />
      {title ? (
        <g data-phase={title.phase} opacity={title.opacity}>
          <LabelInRoom
            text={phaseLabels[title.phase]}
            fit={{
              slotId: `phaseLabels.${title.phase}`,
              fieldPath: ["phaseLabels", title.phase],
            }}
            {...PHASE}
            color={accent}
          />
        </g>
      ) : undefined}
    </>
  );
}
