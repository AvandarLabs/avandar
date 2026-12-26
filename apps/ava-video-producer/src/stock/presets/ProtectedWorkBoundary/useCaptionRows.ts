import { prop } from "@avandar/utils";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BLOCK, PLAN } from "./boundaryLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ProtectedWorkBoundary.schema";

type Row = { y: number; bottom: number };

/** The rows of the words in the blocks, and where the longest of them ends. */
export type CaptionRows = { name: Row; kind: Row; end: number };

/** From the last baseline of the names to the first one of the kinds. */
const ROW_GAP = 1.7;
/** The height of capitals, and the depth of tails, in type sizes. */
const LETTERS = { above: 0.95, below: 0.25 };
/** The distance of lines in a theme that names none, in type sizes. */
const DEFAULT_LINE_HEIGHT = 1.3;

/**
 * The rows that the names and the kinds of all blocks share. The kinds follow
 * the longest name, and take its row where no names are shown. Lines move
 * together where a theme sets them too far apart for both.
 */
export function useCaptionRows({
  input: { slots, labels, showSlotLabels },
  type: { fontSize, drop },
}: Readonly<{ input: Input; type: RoomyType }>): CaptionRows {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const width = PLAN.width / slots.length - 2 * BLOCK.margin;
  const countSteps = (texts: readonly string[]): number => {
    return Math.max(
      ...texts.map((text) => {
        const layout = getRoomyLabelLayout({ role, fontSize, text, width });
        return layout ? getLetterReachFromLayout(layout).numLines - 1 : 0;
      }),
    );
  };
  const y = PLAN.y + BLOCK.wordsY + drop;
  const bottom = PLAN.y + BLOCK.wordsBottom;
  const nameSteps = countSteps(slots.map(prop("label")));
  const kindSteps = countSteps(
    slots.map(({ kind }) => {
      return labels[kind];
    }),
  );
  const room = (bottom - y) / fontSize - ROW_GAP - LETTERS.below;
  const lineHeight = Math.min(
    role.lineHeight ?? DEFAULT_LINE_HEIGHT,
    room / Math.max(1, nameSteps + kindSteps),
  );
  const kindY = showSlotLabels
    ? y + fontSize * (nameSteps * lineHeight + ROW_GAP)
    : y;
  return {
    name: { y, bottom: kindY - fontSize * LETTERS.above },
    kind: { y: kindY, bottom },
    end: kindY + fontSize * (kindSteps * lineHeight + LETTERS.below),
  };
}
