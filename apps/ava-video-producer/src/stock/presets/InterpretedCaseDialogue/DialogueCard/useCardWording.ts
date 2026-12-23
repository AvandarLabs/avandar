import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { ROLE_MARK_SIZE } from "../getDialogueLayout";
import { useDialogueLine } from "../useDialogueLine";
import { useCardRadius } from "./useCardRadius";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CardPlace, WordingRole } from "../getDialogueLayout";
import type { Input } from "../InterpretedCaseDialogue.schema";

type Options = {
  input: Input;
  turnIndex: number;
  role: WordingRole;
  place: CardPlace;
};

/** A card's three texts, measured. */
type CardWording = {
  /** Who said it first, also on an interpretation. */
  speaker: StockTextLayout | undefined;
  /** The language of these words. */
  language: StockTextLayout | undefined;
  words: StockTextLayout | undefined;
  /** The first baseline of the words. */
  wordsY: number;
};

/** The space around the texts, and between the language and the mark. */
const PADDING = 15;
/** First baselines, each from the last line above it or the card's edge. */
const STEPS = { speaker: 21, language: 17, words: 23 };
/** What two lines of a language need under their first baseline. */
const LANGUAGE_ROOM = 21;
/**
 * From the card's upper right corner to its mark, which stands beside the
 * language. The longest names need the whole row above it.
 */
export const MARK_INSET = {
  /** From the card's right edge to the mark's. */
  x: 14,
  /** From the card's upper edge to the mark's. */
  y: 26,
};
/** Keeps the words off the card's lower edge in the heaviest lines. */
const BOTTOM_ROOM = 6;
const NAME_SIZE = 12;
/** An interpretation is an echo, one step smaller than the original. */
const WORDS_SIZE = { original: 14, interpreted: 12 } as const;

function _getRise(fitted: StockTextLayout | undefined): number {
  return fitted ? getLastBaselineRise(fitted) : 0;
}

/** The rounded outline that every text of a card must stay inside. */
function useCardContainer({ role, place }: Pick<Options, "role" | "place">) {
  const radius = useCardRadius();
  const line = useDialogueLine(role);
  return { ...place, radius, stroke: line / 2 };
}

/** Whose language the words are in: an interpretation is in the listener's. */
function _getLanguageOwner({
  person,
  role,
}: Readonly<{
  person: "participant" | "worker";
  role: WordingRole;
}>): "participant" | "worker" {
  const listener = person === "participant" ? "worker" : "participant";
  return role === "original" ? person : listener;
}

type NameOptions = Options & {
  container: ReturnType<typeof useCardContainer>;
};

/** The speaker's name and, right under it, the language of the words. */
function useCardNames({
  input,
  turnIndex,
  role,
  place,
  container,
}: Readonly<NameOptions>): Pick<CardWording, "speaker" | "language"> & {
  /** The first baseline of the language. */
  languageY: number;
} {
  const { speaker: person } = input.turns[turnIndex];
  const languageOf = _getLanguageOwner({ person, role });
  const width = place.width - 2 * PADDING;
  const name = {
    x: place.left + PADDING,
    fontSize: NAME_SIZE,
    maxLines: 2,
  } as const;
  const speakerY = place.top + STEPS.speaker;
  const speaker = useLabelInRoom({
    ...name,
    text: input.people[person],
    y: speakerY,
    width,
    bottom: place.top + MARK_INSET.y,
    fit: {
      slotId: `turns.${turnIndex}.${role}.speaker`,
      fieldPath: ["people", person],
      container,
    },
  });
  const languageY = speakerY + _getRise(speaker) + STEPS.language;
  const language = useLabelInRoom({
    ...name,
    text: input.languages[languageOf],
    y: languageY,
    width: width - ROLE_MARK_SIZE.width - PADDING,
    bottom: languageY + LANGUAGE_ROOM,
    fit: {
      slotId: `turns.${turnIndex}.${role}.language`,
      fieldPath: ["languages", languageOf],
      container,
    },
  });
  return { speaker, language, languageY };
}

/**
 * Measures the texts of one card from top to bottom, each under whatever the
 * one before it takes. The words sit a third of the way down the space that
 * is left, so a short sentence does not stick to the names.
 */
export function useCardWording(options: Readonly<Options>): CardWording {
  const { input, turnIndex, role, place } = options;
  const container = useCardContainer({ role, place });
  const names = useCardNames({ ...options, container });
  const { speaker, language, languageY } = names;
  const field = role === "original" ? "originalText" : "interpretedText";
  const highestY = languageY + _getRise(language) + STEPS.words;
  const bottom = place.top + place.height - BOTTOM_ROOM;
  const words = useLabelInRoom({
    text: input.turns[turnIndex][field],
    x: place.left + PADDING,
    y: highestY,
    width: place.width - 2 * PADDING,
    fontSize: WORDS_SIZE[role],
    maxLines: 4,
    bottom,
    fit: {
      slotId: `turns.${turnIndex}.${field}`,
      fieldPath: ["turns", turnIndex, field],
      container,
    },
  });
  const below = words ? getLetterReachFromLayout(words).below : 0;
  const spare = bottom - below - _getRise(words) - highestY;
  return {
    speaker,
    language,
    words,
    wordsY: highestY + Math.max(0, spare) / 3,
  };
}
