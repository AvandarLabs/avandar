import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Authored operator cue precedes the supplied placement. */
export function ComputeHeader({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const period = frame < 108 ? "before" : "after";
  return (
    <g>
      <SceneLabel
        text={input.windowLabel}
        fit={{ slotId: "windowLabel", fieldPath: ["windowLabel"] }}
        x={55}
        y={34}
        width={400}
      />
      <SceneLabel
        text={input.copy[period]}
        fit={{ slotId: `copy.${period}`, fieldPath: ["copy", period] }}
        x={500}
        y={34}
        width={400}
      />
      <SceneLabel
        text={input.decision.actorLabel}
        fit={{
          slotId: "decision.actorLabel",
          fieldPath: ["decision", "actorLabel"],
        }}
        x={55}
        y={70}
        width={350}
      />
      <g opacity={motion.reveal(frame, 24)}>
        <SceneLabel
          text={input.decision.actionLabel}
          fit={{
            slotId: "decision.actionLabel",
            fieldPath: ["decision", "actionLabel"],
          }}
          x={500}
          y={70}
          width={400}
        />
      </g>
    </g>
  );
}
