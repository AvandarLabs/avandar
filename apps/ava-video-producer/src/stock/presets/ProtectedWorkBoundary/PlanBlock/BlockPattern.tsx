import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BLOCK } from "../boundaryLayout.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  box: { x: number; y: number; width: number; height: number };
  patternId: string;
  /** Where the words of the blocks end. */
  wordsEnd: number;
};

/** Between the pattern and the outline of its block, or its words. */
const GAPS = { outline: 4, words: 10 };

/** The pattern of protected time, over and under the words of its block. */
export function BlockPattern({
  id,
  box: { x, y, width, height },
  patternId,
  wordsEnd,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const areas = [
    { top: y + GAPS.outline, bottom: y + BLOCK.zone },
    { top: wordsEnd + GAPS.words, bottom: y + height - GAPS.outline },
  ].filter(({ top, bottom }) => {
    return bottom > top;
  });
  return areas.map(({ top, bottom }) => {
    return (
      <rect
        key={top}
        data-protected-pattern={id}
        x={x + GAPS.outline}
        y={top}
        width={width - 2 * GAPS.outline}
        height={bottom - top}
        fill={`url(#${patternId})`}
        opacity={atomic.opacity["40"]}
      />
    );
  });
}
