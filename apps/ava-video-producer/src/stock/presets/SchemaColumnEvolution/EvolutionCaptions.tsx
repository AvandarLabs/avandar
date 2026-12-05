import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Optional version captions leave the evidence boundary visible. */
export function EvolutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      {input.showVersionLabels ? (
        <LabelSlots
          fits={[
            {
              slotId: "phaseLabels.before",
              fieldPath: ["phaseLabels", "before"],
            },
            {
              slotId: "phaseLabels.expanded",
              fieldPath: ["phaseLabels", "expanded"],
            },
          ]}
          labels={[
            [input.phaseLabels.before, 80, 65, 375, 16, 3],
            [input.phaseLabels.expanded, 500, 65, 380, 16, 3],
          ]}
        />
      ) : null}
      {input.showVersionLabels && frame >= 132 ? (
        <g opacity={motion.reveal(frame, 132)}>
          <LabelSlots
            labels={[[input.phaseLabels.later, 80, 520, 800, 16, 1]]}
            fits={[
              {
                slotId: "phaseLabels.later",
                fieldPath: ["phaseLabels", "later"],
              },
            ]}
          />
        </g>
      ) : null}
      <LabelSlots
        labels={[[input.evidenceLabel, 80, 550, 800, 12, 3]]}
        fits={[{ slotId: "evidenceLabel", fieldPath: ["evidenceLabel"] }]}
      />
    </g>
  );
}
