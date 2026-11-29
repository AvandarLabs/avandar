import { JigMovingCheckedLabel } from "./JigMovingCheckedLabel";
import type { useSharedJigPreparationPresentation } from "./useSharedJigPreparationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useSharedJigPreparationPresentation>,
  "scene" | "tokens"
>;
/** Render the jig maker label. */
export function JigMakerLabel({ scene, tokens }: Readonly<Props>): ReactNode {
  return (
    <JigMovingCheckedLabel
      slotId="makerLabel"
      x={Math.min(610, scene.guideX - 40)}
      color={tokens.color.highlight}
    />
  );
}
