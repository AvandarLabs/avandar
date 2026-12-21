import { SceneText } from "./SceneText";
import type { Input } from "./SchoolCostSatchel.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Draws the scene's SatchelHeading group with fixed authored geometry. */
export function SatchelHeading({ input }: Readonly<Props>): ReactNode {
  return (
    <>
      <SceneText
        fit={{ slotId: "periodLabel", fieldPath: ["periodLabel"] }}
        text={input.periodLabel}
        anchor="middle"
        slot={[480, 52, 830, 18, 2]}
      />
      <SceneText
        fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"] }}
        text={input.unitLabel}
        anchor="middle"
        slot={[600, 120, 570, 14, 1]}
      />
      <SceneText
        fit={{
          slotId: "sceneLabels.school",
          fieldPath: ["sceneLabels", "school"],
        }}
        text={input.sceneLabels.school}
        anchor="middle"
        slot={[140, 100, 180, 14, 3]}
      />
    </>
  );
}
