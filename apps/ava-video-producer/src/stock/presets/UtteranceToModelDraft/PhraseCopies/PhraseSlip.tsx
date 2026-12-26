import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

/** What stays free around the words. */
const PADDING = 4;

/**
 * The slip a phrase travels on, just as large as its words. It hides the
 * lines that it passes, so the words can be read all the way.
 */
export function PhraseSlip({
  fitted,
  accent,
}: Readonly<{ fitted: StockTextLayout; accent: string }>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const fill = useCopyFill();
  const { above } = getLetterReachFromLayout(fitted);
  const below =
    getLastBaselineRise(fitted) + getLastLineDepthFromLayout(fitted);
  const words = getPaintedWidthFromLayout(fitted);
  const isCentered = fitted.slot.anchor === "middle";
  return (
    <SteadyRect
      x={-PADDING - (isCentered ? words / 2 : 0)}
      y={-above - PADDING}
      width={words + 2 * PADDING}
      height={above + below + 2 * PADDING}
      rx={scales.corner(corner.chip)}
      {...{ fill, strokeWidth }}
      stroke={accent}
    />
  );
}
