import { SketchedShape } from "../../primitives/SketchedShape";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** The source tile's downstream arrow keeps its original path geometry. */
export function PickerObservationFlowArrow({
  x,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <SketchedShape
      shape={{
        kind: "path",
        d: `M${x + 12} 315 H${x + 132} m-7 -5 l7 5 l-7 5`,
      }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={tokens.color.line}
    />
  );
}
