import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { CARD, getCardX } from "./foundationGeometry";
import type {
  StockTextLayout,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedFoundation.schema";

/** An approach's measured words, each where it is painted on the card. */
export type ApproachWording = {
  /** Undefined when preflight has recorded that it does not fit. */
  name: StockTextLayout | undefined;
  trait: StockTextLayout | undefined;
};

const NAME_SIZE = 20;
const TRAIT_SIZE = 16;
const NAME_Y = 220;
/** Where the trait stands, unless a long name reaches further down. */
const TRAIT_Y = 285;
const COLUMN = { width: 320, maxLines: 3, anchor: "middle" } as const;

/** Between the letters of the name and those of the trait. */
const GAP = 6;
/** Between the last letters of the trait and the card's outline. */
const EDGE_ROOM = 5;
/** What a trait on all of its lines takes, from its top to its bottom. */
const TRAIT_HEIGHT = TRAIT_SIZE * (1 + (COLUMN.maxLines - 1) * 1.3 + 0.3);

/**
 * Measures both texts of a card together. The name leaves room for the
 * longest trait, and the trait moves down for a name that takes more lines.
 * Lines keep the theme's distance as far as the card has room for it.
 */
export function useApproachWording({
  approach,
  index,
  bounds,
}: Readonly<{
  approach: Input["approaches"][number];
  index: number;
  /** The room inside the card's outline. */
  bounds: StockTextRectangle;
}>): ApproachWording {
  const x = getCardX(index) + CARD.width / 2;
  const bottom = bounds.y + bounds.height - EDGE_ROOM;
  const name = useLabelInRoom({
    ...COLUMN,
    y: NAME_Y,
    fontSize: NAME_SIZE,
    x,
    text: approach.label,
    bottom: bottom - TRAIT_HEIGHT - GAP,
    fit: {
      slotId: `approaches.${index}.label`,
      fieldPath: ["approaches", index, "label"],
      bounds,
    },
  });
  const nameEnd = name
    ? NAME_Y + getLastBaselineRise(name) + getLetterReachFromLayout(name).below
    : NAME_Y;
  const trait = useLabelInRoom({
    ...COLUMN,
    fontSize: TRAIT_SIZE,
    x,
    y: Math.max(TRAIT_Y, nameEnd + GAP + TRAIT_SIZE),
    text: approach.distinction,
    bottom,
    fit: {
      slotId: `approaches.${index}.distinction`,
      fieldPath: ["approaches", index, "distinction"],
      bounds,
    },
  });
  return { name, trait };
}
