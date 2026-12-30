import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { VoluntaryFamilyReunion } from "../VoluntaryFamilyReunion";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../VoluntaryFamilyReunion.fixtures";
import { inputSchema, type Input } from "../VoluntaryFamilyReunion.schema";

/** Draws the preset under every theme its tests use. */
export const reunionStage = makeCardStage<Input>({
  presetId: "voluntary-family-reunion",
  Preset: VoluntaryFamilyReunion,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

/** Names with words that are nearly as wide as a person has room for. */
export const LONG_NAMES = [
  "Uncle Bartholomew",
  "Grandmother Rosa",
  "Aunt Maximiliana",
  "Cousin Alexandria",
  "Great-aunt Josefina",
  "Nephew Sebastian",
];

/** Inputs by what each one shows. */
export const REUNION_INPUTS = {
  /** Two and one, waving. */
  default: DEFAULT_INPUT,
  /** One and one. */
  minimum: MINIMUM_INPUT,
  /** Three and three with the longest names. */
  dense: DENSE_INPUT,
  /** Three and one with names and open arms. */
  changed: CHANGED_INPUT,
  /** Three and three with open arms. */
  openDense: { ...DENSE_INPUT, greeting: "open-arms" },
  /** Three and three with names of two words, some of them long. */
  longNames: {
    ...DENSE_INPUT,
    groups: DENSE_INPUT.groups.map((group, groupIndex) => {
      return {
        ...group,
        members: group.members.map((member, index) => {
          return { ...member, label: LONG_NAMES[groupIndex * 3 + index] };
        }),
      };
    }),
  },
  /** The accepted cards have nothing to say. */
  silent: {
    ...DEFAULT_INPUT,
    invitationLabels: { ...DEFAULT_INPUT.invitationLabels, acceptance: "" },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const REUNION_INPUT_NAMES = Object.keys(REUNION_INPUTS) as ReadonlyArray<
  keyof typeof REUNION_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = Readonly<{
  frame: number;
  input?: Input;
  themeName?: string;
}>;

/** One person as painted: the place, the ink, and the ends of both arms. */
export type Person = {
  id: string;
  x: number;
  ink: Ink[];
  head: Box;
  /** Corners of each arm, from the shoulder to the hand. */
  arms: Array<Array<{ x: number; y: number }>>;
};

/** Draws one frame. */
export function drawReunion({
  input = REUNION_INPUTS.default,
  ...shot
}: Shot): string {
  return reunionStage.draw({ input, ...shot });
}

/** Everything painted under one mark. */
export function getMarkedInk({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** Where everybody stands, in the order of the input. */
export function getPlaces(shot: Shot): number[] {
  return [
    ...drawReunion(shot).matchAll(/<g data-member="[^"]*" data-x="([^"]*)"/g),
  ].map(([, x]) => {
    return Number(x);
  });
}

function _getArms(member: string): Person["arms"] {
  const d = member.match(/data-greeting-arm[^>]*>.*?<path d="([^"]*)"/)![1];
  return d
    .split("M")
    .filter(Boolean)
    .map((stroke) => {
      const numbers = stroke.match(/-?[\d.]+/g)!.map(Number);
      return numbers.flatMap((x, index) => {
        return index % 2 === 0 ? [{ x, y: numbers[index + 1] }] : [];
      });
    });
}

/** Everybody in a frame. Arms are read under themes with smooth lines. */
export function getPeople({
  markup,
  hasSmoothLines = true,
}: Readonly<{ markup: string; hasSmoothLines?: boolean }>): Person[] {
  const members = markup.split("<g data-member=").slice(1);
  const ink = getMarkedInk({ markup, name: "data-member" });
  return members.map((member) => {
    const [, id, x] = member.match(/^"([^"]*)" data-x="([^"]*)"/)!;
    const own = ink.filter(({ data }) => {
      return data["data-member"] === id;
    });
    const head = getUnion(
      own.filter(({ data }) => {
        return data["data-head"] !== undefined;
      }),
    );
    return {
      id,
      x: Number(x),
      ink: own,
      head: head ?? { left: 0, right: 0, top: 0, bottom: 0 },
      arms: hasSmoothLines ? _getArms(member) : [],
    };
  });
}
