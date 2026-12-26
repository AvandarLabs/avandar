import { CARD, PLAN } from "./boundaryLayout.constants";

type Box = { x: number; y: number; width: number; height: number };

/** The box of one of the equal blocks of the plan. */
export function getBlockBox({
  index,
  numBlocks,
}: Readonly<{ index: number; numBlocks: number }>): Box {
  const width = PLAN.width / numBlocks;
  const { x, y, height } = PLAN;
  return { x: x + index * width, y, width, height };
}

/** The box of a card that stands in a block. */
export function getCardInBlock(
  block: Readonly<{ index: number; numBlocks: number }>,
): Box {
  const { x, y, width } = getBlockBox(block);
  return {
    x: x + CARD.gap,
    y: y + CARD.drop,
    width: width - 2 * CARD.gap,
    height: CARD.height,
  };
}
