import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBlockBox } from "../getBlockBox";
import { BlockPattern } from "./BlockPattern";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  numBlocks: number;
  isProtected: boolean;
  accent: string;
  patternId: string;
  /** Where the words of the blocks end. */
  wordsEnd: number;
};

/**
 * One block of the row. Protected time has a pattern all over, except behind
 * its words, so it can be told from a block for work without its color.
 */
export function BlockBody({
  id,
  index,
  numBlocks,
  isProtected,
  accent,
  patternId,
  wordsEnd,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const box = getBlockBox({ index, numBlocks });
  return (
    <>
      <SteadyRect
        data-slot-body={id}
        {...box}
        fill={color.surface}
        stroke={isProtected ? accent : quiet}
        strokeWidth={useCappedStroke("hairline")}
      />
      {isProtected ? (
        <BlockPattern {...{ id, box, patternId, wordsEnd }} />
      ) : null}
    </>
  );
}
