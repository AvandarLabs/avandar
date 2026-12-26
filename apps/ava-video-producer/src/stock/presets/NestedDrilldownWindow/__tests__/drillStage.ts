import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { NestedDrilldownWindow } from "../NestedDrilldownWindow";
import { DEFAULT_INPUT, fixtures } from "../NestedDrilldownWindow.fixtures";
import { inputSchema, type Input } from "../NestedDrilldownWindow.schema";

const PARTS = {
  presetId: "nested-drilldown-window",
  Preset: NestedDrilldownWindow,
  inputSchema,
} as const;

const cardStage = makeCardStage<Input>({ ...PARTS, typeSteps: ["xs"] });
/** The title and the group names at the sizes a theme may give them. */
const OWN_EXTREMES = makeStockTextExtremes({
  fontSizeSteps: ["6xl", "3xs"],
}).filter(({ name }) => {
  return !cardStage.themeNames.includes(name);
});
const ownStage = makePresetStage<Input>({ ...PARTS, themes: OWN_EXTREMES });
const OWN_NAMES = OWN_EXTREMES.map(({ name }) => {
  return name;
});

/** Draws the preset under every theme its tests use. */
export const drillStage: typeof cardStage = {
  ...cardStage,
  themeNames: [...cardStage.themeNames, ...OWN_NAMES],
  paintThemes: [...cardStage.paintThemes, ...OWN_NAMES],
  getTheme: (themeName) => {
    return (OWN_NAMES.includes(themeName) ? ownStage : cardStage).getTheme(
      themeName,
    );
  },
  draw: (shot) => {
    return (
      OWN_NAMES.includes(shot.themeName ?? "classic") ? ownStage : cardStage
    ).draw(shot);
  },
};

type Groups = Input["records"][number]["groups"];

/** Records in the given groups, in this order. */
function _makeRecords({
  groups,
  getLabel = (index) => {
    return `Record ${index + 1}`;
  },
}: Readonly<{
  groups: readonly Groups[];
  getLabel?: (index: number) => string;
}>): Input["records"] {
  return groups.map((pair, index) => {
    return { id: `r${index}`, label: getLabel(index), groups: pair };
  });
}

const WIDEST_GROUPS = ["A", "B", "C"].map((letter) => {
  return `${"W".repeat(17)}${letter}`;
});

function _getWidestName(): string {
  return "W".repeat(22);
}

/** Eight records by the places of their two groups among the widest names. */
function _makeWidest(places: ReadonlyArray<[number, number]>): Input {
  return {
    ...fixtures[2].input,
    records: _makeRecords({
      groups: places.map(([group, subgroup]) => {
        return [WIDEST_GROUPS[group], WIDEST_GROUPS[subgroup]];
      }),
      getLabel: _getWidestName,
    }),
    selectionPath: [WIDEST_GROUPS[0], WIDEST_GROUPS[0]],
  };
}

/** Inputs by what each one shows. */
export const DRILL_INPUTS = {
  /** Two of three North records are Stored, one South record. */
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  /** Three groups of two subgroups, the widest letters in every field. */
  dense: fixtures[2].input,
  /** One level, no context, in the heavier frame. */
  changed: fixtures[3].input,
  /** Eight records of one group, one level. */
  allDetail: fixtures[4].input,
  /** Eight records of one subgroup, both levels. */
  allInOneSubgroup: {
    ...DEFAULT_INPUT,
    records: _makeRecords({
      groups: Array.from({ length: 8 }, () => {
        return ["North", "Stored"];
      }),
      getLabel: (index) => {
        return `Folders for the kits ${index + 1}`;
      },
    }),
  },
  /** Two groups that only differ in the space at their end. */
  spacedNames: {
    ...DEFAULT_INPUT,
    records: DEFAULT_INPUT.records.map((record) => {
      const [area, state] = record.groups;
      return {
        ...record,
        groups: [area === "South" ? "North " : area, state] as Groups,
      };
    }),
  },
  /** The second group and its last subgroup are chosen, without context. */
  lastColumn: {
    ...DEFAULT_INPUT,
    records: _makeRecords({
      groups: [
        ["South", "Stored"],
        ["North", "Review"],
        ["North", "Draft"],
        ["North", "Stored"],
        ["East", "Stored"],
        ["North", "Stored"],
        ["North", "Review"],
        ["North", "Stored"],
      ],
    }),
    retainContext: false,
  },
  /** One group whose eight records spread over three subgroups. */
  oneGroup: {
    ...DEFAULT_INPUT,
    records: _makeRecords({
      groups: ["Draft", "Stored", "Review", "Stored"]
        .concat(["Stored", "Draft", "Review", "Stored"])
        .map((state) => {
          return ["North", state];
        }),
    }),
    selectionStyle: "inset-frame",
  },
  /** Seven of eight records stay until the end. */
  sevenStay: _makeWidest([
    [0, 0],
    [0, 0],
    [0, 0],
    [1, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ]),
  /** Six of the group's eight records share a narrow column. */
  sixInColumn: _makeWidest([
    [0, 1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 2],
    [0, 0],
    [0, 0],
    [0, 0],
  ]),
  /** Only one of the group's eight records leaves its fullest column. */
  sevenInColumn: _makeWidest([
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 1],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ]),
  /** Six records in the first of three columns, the widest everywhere. */
  sixInGroup: _makeWidest([
    [1, 0],
    [0, 1],
    [0, 0],
    [0, 2],
    [0, 0],
    [0, 1],
    [2, 0],
    [0, 0],
  ]),
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const DRILL_INPUT_NAMES = Object.keys(DRILL_INPUTS) as ReadonlyArray<
  keyof typeof DRILL_INPUTS
>;

/** The records an input still shows after some levels of its path. */
export function getMembers({
  input,
  numLevels,
}: Readonly<{ input: Input; numLevels: number }>): string[] {
  const path = input.selectionPath.slice(0, numLevels);
  return input.records
    .filter(({ groups }) => {
      return path.every((value, level) => {
        return groups[level] === value;
      });
    })
    .map(({ id }) => {
      return id;
    });
}

/** Everything painted under one `data-*` attribute. */
export function getInkOf({
  markup,
  attribute,
}: Readonly<{ markup: string; attribute: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[attribute] !== undefined;
  });
}

/** One painted box and how strong it is. */
export type Place = Box & { opacity: number };

/** The boxes painted under an attribute, one for each of its values. */
export function getPlaces(
  options: Readonly<{ markup: string; attribute: string }>,
): Map<string, Place> {
  const inks = getInkOf(options);
  const values = [
    ...new Set(
      inks.map(({ data }) => {
        return data[options.attribute];
      }),
    ),
  ];
  return new Map(
    values.map((value) => {
      const own = inks.filter(({ data }) => {
        return data[options.attribute] === value;
      });
      const opacity = Math.max(
        ...own.map((ink) => {
          return ink.opacity;
        }),
      );
      return [value, { ...getUnion(own)!, opacity }];
    }),
  );
}

/** The cards of a frame by their record. */
export function getCards(markup: string): Map<string, Place> {
  return getPlaces({ markup, attribute: "data-record-id" });
}
