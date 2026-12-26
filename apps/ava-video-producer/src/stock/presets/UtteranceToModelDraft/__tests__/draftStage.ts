import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { UtteranceToModelDraft } from "../UtteranceToModelDraft";
import { DEFAULT_INPUT, fixtures } from "../UtteranceToModelDraft.fixtures";
import { inputSchema, type Input } from "../UtteranceToModelDraft.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const draftStage = makeMarkedStage<Input>({
  presetId: "utterance-to-model-draft",
  Preset: UtteranceToModelDraft,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "xs", "md"],
});

/** The four themes a gallery offers. */
export const BUILT_IN_THEMES: readonly string[] = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** The same input with its only attribute on the second entity. */
function _withSecondOwner(input: Input): Input {
  const [, second] = input.draft.entities;
  return {
    ...input,
    draft: {
      ...input.draft,
      attributes: input.draft.attributes.map((attribute) => {
        return { ...attribute, entityId: second.id };
      }),
    },
  };
}

const dense = _getFixture("dense");
const changed = _getFixture("changed");
const [tool, workshop] = DEFAULT_INPUT.draft.entities;

/** "A workshop contains a tool.", so that the relation runs backward. */
const reversed: Input = {
  ...DEFAULT_INPUT,
  sentenceParts: [
    { id: "workshop", text: "A workshop" },
    { id: "relation", text: " contains " },
    { id: "tool", text: "a tool" },
    { id: "stop", text: "." },
  ],
  draft: {
    ...DEFAULT_INPUT.draft,
    relationships: [
      {
        id: "contains",
        label: "contains",
        partId: "relation",
        fromEntityId: workshop.id,
        toEntityId: tool.id,
      },
    ],
  },
};

/** Ordinary words that take a card two lines, and six parts. */
const longWords: Input = {
  ...DEFAULT_INPUT,
  sentenceParts: [
    { id: "a", text: "Refurbished laser cutter " },
    { id: "b", text: "in good order " },
    { id: "c", text: "is on loan to the group in " },
    { id: "d", text: "a neighborhood wood" },
    { id: "e", text: "shop" },
    { id: "f", text: "." },
  ],
  draft: {
    entities: [
      { id: "one", label: "Refurbished laser cutter", partId: "a" },
      { id: "two", label: "neighborhood wood", partId: "d" },
    ],
    relationships: [
      {
        id: "three",
        label: "is on loan to the group",
        partId: "c",
        fromEntityId: "one",
        toEntityId: "two",
      },
    ],
    attributes: [
      { id: "four", label: "in good order", partId: "b", entityId: "one" },
    ],
  },
};

/** Parts as long as they may be, which take three lines in wide letters. */
const longParts: Input = {
  ...DEFAULT_INPUT,
  sentenceParts: [
    { id: "a", text: "W".repeat(28) },
    { id: "b", text: "W".repeat(28) },
    { id: "c", text: "W".repeat(28) },
    { id: "d", text: "WWWWW." },
  ],
  draft: {
    entities: [
      { id: "one", label: "W".repeat(24), partId: "a" },
      { id: "two", label: "W".repeat(24), partId: "b" },
    ],
    relationships: [
      {
        id: "three",
        label: "W".repeat(24),
        partId: "c",
        fromEntityId: "one",
        toEntityId: "two",
      },
    ],
    attributes: [{ id: "four", label: "WWWWW", partId: "d", entityId: "two" }],
  },
};

/** No attribute, so the cards stand close under a title of two lines. */
const longTitle: Input = {
  ...longParts,
  copy: { ...DEFAULT_INPUT.copy, draft: "W".repeat(48) },
  draft: { ...longParts.draft, attributes: [] },
};

/** A phrase of three lines, which has no room over a title. */
export const TALL_PHRASE_INPUT: Input = {
  ...longTitle,
  sentenceParts: [
    { id: "a", text: `${"W".repeat(6)} ${"W".repeat(18)} WW` },
    ...longParts.sentenceParts.slice(1),
  ],
  draft: {
    ...longTitle.draft,
    entities: [
      { id: "one", label: "W".repeat(6), partId: "a" },
      longTitle.draft.entities[1],
    ],
  },
};

/** Inputs by layout, by direction, by owner and by how long the words are. */
export const DRAFT_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  /** Seven parts and an attribute, all as wide as they may be. */
  dense,
  /** An attribute, stacked, without guides, accepted. */
  changed,
  reversed,
  reversedStacked: { ...reversed, modelLayout: "stacked" },
  denseStacked: { ...dense, modelLayout: "stacked" },
  changedAcross: {
    ...changed,
    modelLayout: "horizontal",
    showSourceGuides: true,
  },
  secondOwner: _withSecondOwner(dense),
  secondOwnerStacked: {
    ..._withSecondOwner(changed),
    showSourceGuides: true,
  },
  /** The second entity is named before the first one. */
  otherOrder: {
    ...DEFAULT_INPUT,
    draft: { ...DEFAULT_INPUT.draft, entities: [workshop, tool] },
  },
  acceptedPlain: {
    ...DEFAULT_INPUT,
    review: { ...DEFAULT_INPUT.review, outcome: "accept" },
  },
  longWords,
  longParts,
  longTitle,
  longWordsStacked: { ...longWords, modelLayout: "stacked" },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const DRAFT_NAMES = Object.keys(DRAFT_INPUTS) as Array<
  keyof typeof DRAFT_INPUTS
>;

/** What a phrase becomes a card for. */
type Item = { id: string; label: string; partId: string };

/** Every item of a draft, in the order in which its phrase travels. */
export function getItems({ draft }: Readonly<Input>): Item[] {
  return [...draft.entities, ...draft.relationships, ...draft.attributes];
}

/** A text on one frame: how solid it is and where its letters are. */
export type SeenText = Box & { label: string; opacity: number; size: number };

/** Every text of a frame. */
export function getTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getDrawnStockPaintFromMarkup(draftStage.drawShot(shot)).texts.map(
    (drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0] ?? {};
      const { label, fontSize: size } = drawn;
      return { left, top, right, bottom, opacity, label, size };
    },
  );
}

/**
 * Every place where words run into something they do not belong to. The parts
 * of the sentence are left out among themselves: they are one line of text.
 */
export function listDraftClashes(shot: Readonly<Shot<Input>>): string[] {
  const { input = DEFAULT_INPUT } = shot;
  const pieces = input.sentenceParts.map(({ text }) => {
    return JSON.stringify(text).toLowerCase();
  });
  return listWordClashes({ markup: draftStage.drawShot(shot) }).filter(
    (clash) => {
      const [first, second] = clash.toLowerCase().split(" runs into ");
      const isPiece = (label: string | undefined) => {
        return pieces.some((piece) => {
          return label?.startsWith(piece);
        });
      };
      return !(isPiece(first) && isPiece(second));
    },
  );
}

/** The card of an item on one frame, or undefined while there is none. */
export function getCard({
  id,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ id: string }>>): Box | undefined {
  return draftStage.getMarkedBox({
    ...shot,
    name: "data-model-item",
    value: id,
  });
}

/** The role and the label on the card of an item, from the top down. */
export function getCardTexts(
  shot: Readonly<Shot<Input> & Readonly<{ id: string }>>,
): SeenText[] {
  const card = getCard(shot);
  return card
    ? getTexts(shot).filter(({ left, top, right, bottom }) => {
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        return (
          x > card.left && x < card.right && y > card.top && y < card.bottom
        );
      })
    : [];
}

/** When the phrase of each kind of item leaves the sentence and is down. */
const TRANSFERS = {
  entities: [
    { cue: 39, land: 56 },
    { cue: 59, land: 76 },
  ],
  relationships: [{ cue: 79, land: 99 }],
  attributes: [{ cue: 108, land: 121 }],
};

/** An item with the frames its phrase leaves on and is down on. */
type TimedItem = Item & { cue: number; land: number };

/** The items of a draft with the frames their phrases travel on. */
export function getTimedItems(input: Readonly<Input>): TimedItem[] {
  return (["entities", "relationships", "attributes"] as const).flatMap(
    (kind) => {
      return input.draft[kind].map(({ id, label, partId }, index) => {
        return { id, label, partId, ...TRANSFERS[kind][index] };
      });
    },
  );
}

/** The phrase that travels for an item, or undefined while none does. */
export function getCopy({
  id,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ id: string }>>): Box | undefined {
  return draftStage.getMarkedBox({
    ...shot,
    name: "data-phrase-copy",
    value: id,
  });
}
