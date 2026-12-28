import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERSON_SIZE, SHOULDER_Y } from "../rehearsalLayout.constants";
import { RehearsalPerson } from "./RehearsalPerson";
import { useArmStroke } from "./useArmStroke";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = Pick<RehearsalScene, "companionX" | "supportHand">;

/** The companion the learner chose, who may hold out a hand in the end. */
export function Companion({
  companionX,
  supportHand,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useArmStroke();
  return (
    <g data-figure="companion">
      <RehearsalPerson
        who="companion"
        x={companionX}
        color={color.accentAlt}
        omittedArms={supportHand ? "right" : undefined}
      />
      {supportHand ? (
        <g data-support-gesture="alongside">
          <SteadyShape
            shape={{
              kind: "path",
              d: getArmPathFromShoulder({
                shoulder: { x: companionX, y: SHOULDER_Y },
                hand: supportHand,
                size: PERSON_SIZE,
                side: "right",
              }),
            }}
            profile={sketch.shape}
            stroke={color.accentAlt}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </g>
      ) : undefined}
    </g>
  );
}
