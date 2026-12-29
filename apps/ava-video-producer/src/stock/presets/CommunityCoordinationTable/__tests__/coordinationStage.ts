import { propEq } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { CommunityCoordinationTable } from "../CommunityCoordinationTable";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  fixtures,
} from "../CommunityCoordinationTable.fixtures";
import { inputSchema, type Input } from "../CommunityCoordinationTable.schema";

type Place = Input["places"][number];

/** The frame on which the marker, its row and the header change together. */
export const CONTACT_FRAME = 105;

/** Changes the one text role that the table is written in. */
function _setData(style: Readonly<Record<string, unknown>>): {
  text: { graphic: { data: Readonly<Record<string, unknown>> } };
} {
  return { text: { graphic: { data: style } } };
}

/** The table under every theme its rules are checked with. */
export const COORDINATION_STAGE = makePresetStage<Input>({
  presetId: "community-coordination-table",
  Preset: CommunityCoordinationTable,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs", "md"],
      textRoles: [],
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return makeClassicTheme({
        name: `wide-letters-${letterSpacing}`,
        semantic: _setData({ letterSpacing }),
      });
    }),
    makeClassicTheme({
      name: "large-wide-type",
      semantic: _setData({ size: "96px", letterSpacing: 0.4 }),
    }),
    makeClassicTheme({
      name: "light-and-clear",
      semantic: {
        color: {
          surface: "#eef2f5",
          textMuted: "#ffffff",
          accent: "#ffffff40",
          inactive: "#ffffff00",
        },
      },
    }),
    makeClassicTheme({
      name: "zero-tempo",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "fast-tempo",
      semantic: { motion: { tempo: 1.5, staggerScale: 2 } },
    }),
  ],
});

/** Sends the second team to place C, so that the request at B stays open. */
const OTHER_REQUEST: Input = {
  ...DEFAULT_INPUT,
  teams: DEFAULT_INPUT.teams.map((team) => {
    return team.id === "b"
      ? { ...team, serviceLabel: "Shelter desk", agreedPlaceId: "c" }
      : team;
  }),
};

/** Two other teams already work at the place the second team moves to. */
const OCCUPIED_TARGET: Input = {
  ...DEFAULT_INPUT,
  teams: [
    ...DEFAULT_INPUT.teams,
    ...["c", "d"].map((id) => {
      return {
        ...DEFAULT_INPUT.teams[1],
        id,
        label: `Example team ${id.toUpperCase()}`,
        initialPlaceId: "b",
      };
    }),
  ],
};

/** The longest names in ordinary words, with two requests left open. */
const LONG_WORDS: Input = {
  ...OCCUPIED_TARGET,
  places: ["a", "b", "c", "d"].map((id, index) => {
    return {
      id,
      label: "Neighbourhood riverside",
      x: [0.2, 0.8, 0.5, 0.75][index],
      y: [0.25, 0.3, 0.55, 0.8][index],
      requestLabel: "Shelter desk and information",
    };
  }),
  teams: OCCUPIED_TARGET.teams.map((team) => {
    return {
      ...team,
      label: "Volunteer team downtown",
      serviceLabel: "Information and advice",
    };
  }),
  planLabels: {
    initial: "Plan before the conversation",
    agreed: "Plan after the conversation",
    unassigned: "This request remains open",
  },
};

/** Four teams start at one place, and the first of them moves on. */
const FOUR_AT_ONE_PLACE: Input = {
  ...DENSE_INPUT,
  teams: DENSE_INPUT.teams.map((team, index) => {
    return {
      ...team,
      initialPlaceId: "0",
      agreedPlaceId: index === 0 ? "3" : "0",
    };
  }),
};

/** Moves the target of the default into one corner of the authored field. */
function _makeCornerInput([x, y]: readonly [number, number]): Input {
  const [origin, target, other] = DEFAULT_INPUT.places;
  const places: Place[] = [
    { ...origin, x: 1 - x, y: 1 - y },
    { ...target, x, y },
    { ...other, x: 0.5, y: 0.5 },
  ];
  return { ...OCCUPIED_TARGET, places };
}

/** Every input the table's rules are checked with, by name. */
export const COORDINATION_INPUTS: ReadonlyArray<{ id: string; input: Input }> =
  [
    ...fixtures,
    { id: "other-request", input: OTHER_REQUEST },
    { id: "occupied-target", input: OCCUPIED_TARGET },
    { id: "long-words", input: LONG_WORDS },
    { id: "four-at-one-place", input: FOUR_AT_ONE_PLACE },
    {
      id: "flags-at-one-place",
      input: { ...FOUR_AT_ONE_PLACE, markerStyle: CHANGED_INPUT.markerStyle },
    },
    ...(
      [
        [0.15, 0.15],
        [0.85, 0.15],
        [0.15, 0.85],
        [0.85, 0.85],
      ] as const
    ).map((corner) => {
      return {
        id: `corner-${corner.join("-")}`,
        input: _makeCornerInput(corner),
      };
    }),
  ];

/** Finds one of the inputs above by name. */
export function getCoordinationInput(name: string): Input {
  const entry = COORDINATION_INPUTS.find(propEq("id", name));
  if (!entry) {
    throw new Error(`No coordination input named ${name}`);
  }
  return entry.input;
}
