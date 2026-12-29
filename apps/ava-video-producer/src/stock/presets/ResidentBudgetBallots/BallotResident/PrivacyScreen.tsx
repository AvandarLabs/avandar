import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESIDENT_ROW } from "../ballotScene/ballotScene.constants";
import type { ReactNode } from "react";

type Props = {
  /** The resident's place in the row. */
  index: number;
  /** Left edge of the paper behind the screen. */
  paperX: number;
  opacity: number;
};

/** The screen that keeps a paper private until it is cast. */
export function PrivacyScreen({
  index,
  paperX,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { top, screen } = RESIDENT_ROW;
  return (
    <SteadyRect
      data-privacy-screen={index}
      x={paperX + screen.x}
      y={top + screen.y}
      width={screen.width}
      height={screen.height}
      opacity={opacity}
      fill={tokens.color.surface}
      stroke={tokens.color.line}
    />
  );
}
