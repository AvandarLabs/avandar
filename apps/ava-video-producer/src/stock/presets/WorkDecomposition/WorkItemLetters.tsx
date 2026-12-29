import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PieceLetter } from "./PieceLetter";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { ReactNode } from "react";

type Props = {
  piece: ReturnType<typeof getWorkPartitionFromInput>[number];
  index: number;
  letter: string;
  /** The first baseline of its row in the list. */
  rowY: number;
  color: string;
};

/** The mark at a row of the list, in the tint of its piece. */
const SWATCH = { x: 629, size: 22, rise: 15 };
/** The least a letter keeps from each side of its piece. */
const LETTER_INSET = 3;
/** From the middle of a letter down to its baseline. */
const LETTER_DROP = 4.5;

/** The same letter in a piece and at its row of the list. */
export function WorkItemLetters({
  piece,
  index,
  letter,
  rowY,
  color,
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <PieceLetter
        {...{ letter, index }}
        x={piece.x + piece.shiftX + piece.width / 2}
        y={piece.y + piece.shiftY + piece.height / 2 + LETTER_DROP}
        width={piece.width - 2 * LETTER_INSET}
      />
      <rect
        data-list-mark={letter}
        x={SWATCH.x}
        y={rowY - SWATCH.rise}
        width={SWATCH.size}
        height={SWATCH.size}
        fill={color}
        opacity={alpha.ghost}
      />
      <PieceLetter
        {...{ letter, index }}
        x={SWATCH.x + SWATCH.size / 2}
        y={rowY}
        width={SWATCH.size}
      />
    </>
  );
}
