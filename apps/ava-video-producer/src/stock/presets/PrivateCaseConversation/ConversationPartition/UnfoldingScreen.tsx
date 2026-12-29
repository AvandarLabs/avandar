import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { useConversationLine } from "../useConversationLine";
import { useWallEnds } from "./useWallEnds";
import type { ReactNode } from "react";

type Props = { closure: number };

/** Half as wide as the screen's panel. */
const HALF_WIDTH = 8;
/** Panels the screen is folded from. */
const NUM_FOLDS = 10;

/**
 * A folding screen drawn across the doorway. It comes out of the wall over
 * the doorway, and its folds open as it comes down.
 */
export function UnfoldingScreen({ closure }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const edge = useConversationLine("panel");
  const line = useConversationLine("screen");
  const { upper: top, lower: bottom } = useWallEnds();
  const { x } = CONVERSATION_LAYOUT.doorway;
  if (closure === 0) {
    return undefined;
  }
  const [left, right] = [x - HALF_WIDTH, x + HALF_WIDTH];
  const height = (bottom - top) * closure;
  const creases = Array.from({ length: NUM_FOLDS + 1 }, (_, index) => {
    const creaseY = top + (height * index) / NUM_FOLDS;
    return `${index % 2 === 0 ? left : right} ${creaseY}`;
  });
  const { accentAlt } = tokens.color;
  return (
    <g data-separator-shape="screen">
      <SteadyRect
        x={left}
        y={top}
        width={right - left}
        height={height}
        fill={accentAlt}
        fillOpacity={scales.wash(atomic.opacity["45"])}
        stroke={accentAlt}
        strokeWidth={edge}
      />
      <g data-screen-folds="">
        <SteadyShape
          shape={{ kind: "path", d: `M${creases.join(" L")}` }}
          profile={tokens.sketch.shape}
          stroke={accentAlt}
          strokeWidth={line}
        />
      </g>
    </g>
  );
}
