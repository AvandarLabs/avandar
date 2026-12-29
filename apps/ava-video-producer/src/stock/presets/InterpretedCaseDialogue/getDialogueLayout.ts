import type { Input } from "./InterpretedCaseDialogue.schema";

/** The speaker's own words, or the interpreter's version of them. */
export type WordingRole = "original" | "interpreted";

/** Both roles, in the order they are said. */
export const WORDING_ROLES = ["original", "interpreted"] as const;

/** The size of every role's mark. */
export const ROLE_MARK_SIZE = {
  /** From side to side. */
  width: 18,
  /** From top to bottom. */
  height: 15,
} as const;

/** One card's outline. */
export type CardPlace = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** The room for a role's name with its mark in front. */
export type HeadingPlace = {
  left: number;
  /** The first baseline. */
  y: number;
  right: number;
  /** Where the cards under it begin. */
  bottom: number;
  /** Whether it names a whole row of cards, and not just the one under it. */
  isAcrossRow: boolean;
};

/** Where a link runs, from one card to the other. */
export type LinkPlace = { x1: number; y1: number; x2: number; y2: number };

/** Where everything about the wordings stands. */
export type DialogueLayout = {
  headings: Record<WordingRole, HeadingPlace>;
  /** Both turns, in the order they are said. */
  turns: ReadonlyArray<
    Record<WordingRole, CardPlace> & {
      /** The way from the original to its interpretation. */
      link: LinkPlace;
    }
  >;
};

const LEFT = 48;
const RIGHT = 912;
/** An interpretation is a little smaller than what it renders. */
const SIZE = {
  original: { width: 402, height: 155 },
  interpreted: { width: 382, height: 150 },
};
/** Bare canvas between a link's ends and the cards. */
const LINK_GAP = 10;
/** Clears the outline of a card in the heaviest lines. */
const HEADING_GAP = 5;

const PAIRED_TOPS = [108, 277];
const STACKED_TOPS = { original: 80, interpreted: 285 };
/** From the outer side of a column to its link. */
const STACKED_LINK_INSET = 12;

/** Originals on the left, their interpretations beside them on the right. */
function _makePairedLayout(): DialogueLayout {
  const y = 64;
  const bottom = PAIRED_TOPS[0] - HEADING_GAP;
  const echoLeft = RIGHT - SIZE.interpreted.width;
  const originalRight = LEFT + SIZE.original.width;
  const inset = (SIZE.original.height - SIZE.interpreted.height) / 2;
  const line = { y, bottom, isAcrossRow: false };
  return {
    headings: {
      original: { ...line, left: LEFT, right: originalRight },
      interpreted: { ...line, left: echoLeft, right: RIGHT },
    },
    turns: PAIRED_TOPS.map((top) => {
      const middle = top + SIZE.original.height / 2;
      return {
        original: { ...SIZE.original, left: LEFT, top },
        interpreted: { ...SIZE.interpreted, left: echoLeft, top: top + inset },
        link: {
          x1: originalRight + LINK_GAP,
          y1: middle,
          x2: echoLeft - LINK_GAP,
          y2: middle,
        },
      };
    }),
  };
}

/** One column: an original, its interpretation and the link between them. */
function _getStackedTurn(column: number): DialogueLayout["turns"][number] {
  const isFirst = column === 0;
  const linkX = isFirst
    ? LEFT + STACKED_LINK_INSET
    : RIGHT - STACKED_LINK_INSET;
  const getCard = (role: WordingRole): CardPlace => {
    const size = SIZE[role];
    return {
      ...size,
      left: isFirst ? LEFT : RIGHT - size.width,
      top: STACKED_TOPS[role],
    };
  };
  return {
    original: getCard("original"),
    interpreted: getCard("interpreted"),
    link: {
      x1: linkX,
      y1: STACKED_TOPS.original + SIZE.original.height + LINK_GAP,
      x2: linkX,
      y2: STACKED_TOPS.interpreted - LINK_GAP,
    },
  };
}

/**
 * One turn per column, the first on the left. Every original is in the upper
 * row and its interpretation right under it. Each row has one heading across
 * both cards, and the links pass the lower one on the outside.
 */
function _makeStackedLayout(): DialogueLayout {
  // The lower heading stands between the two links.
  const linkRoom = STACKED_LINK_INSET + ROLE_MARK_SIZE.width;
  return {
    headings: {
      original: {
        left: LEFT,
        right: RIGHT,
        y: 64,
        bottom: STACKED_TOPS.original - HEADING_GAP,
        isAcrossRow: true,
      },
      interpreted: {
        left: LEFT + linkRoom,
        right: RIGHT - linkRoom,
        y: 265,
        bottom: STACKED_TOPS.interpreted - HEADING_GAP,
        isAcrossRow: true,
      },
    },
    turns: [0, 1].map(_getStackedTurn),
  };
}

const LAYOUTS: Record<Input["bubbleLayout"], DialogueLayout> = {
  paired: _makePairedLayout(),
  stacked: _makeStackedLayout(),
};

/**
 * Where the cards, the links between them and the names of the roles stand.
 * The two roles always keep their own side or row, whoever speaks.
 */
export function getDialogueLayout(
  bubbleLayout: Input["bubbleLayout"],
): DialogueLayout {
  return LAYOUTS[bubbleLayout];
}
