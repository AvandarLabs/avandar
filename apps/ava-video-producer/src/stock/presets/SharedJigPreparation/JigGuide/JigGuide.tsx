import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JigMovingCheckedLabel } from "../JigMovingCheckedLabel";
import { JigPattern } from "../JigPattern/JigPattern";
import { GuideCarryArm } from "./GuideCarryArm";
import type { getJigSceneFromFrame } from "../getJigSceneFromFrame";
import type { Input } from "../SharedJigPreparation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; scene: ReturnType<typeof getJigSceneFromFrame> };
/** One reusable guide keeps its label, selected pattern and holding hand. */
export function JigGuide({ input, scene }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <JigMovingCheckedLabel
        slotId="guide.label"
        x={Math.min(690, scene.guideX)}
        color={tokens.color.highlight}
      />
      <g data-guide="one">
        <JigPattern
          x={scene.guideX}
          y={scene.guideY}
          pattern={input.guide.pattern}
          progress={scene.formed}
          isGuide
          color={tokens.color.highlight}
        />
      </g>
      <GuideCarryArm guideX={scene.guideX} />
    </g>
  );
}
