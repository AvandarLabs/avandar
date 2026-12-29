import { propEq } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { RetailShelfReplenishment } from "../RetailShelfReplenishment";
import { DEFAULT_INPUT, fixtures } from "../RetailShelfReplenishment.fixtures";
import { inputSchema, type Input } from "../RetailShelfReplenishment.schema";

/** The text roles the shelf reads: exact data, and its counts. */
const TEXT_ROLES = ["data", "secondary"] as const;

/** Spaces the letters of every text role the shelf reads. */
function _spaceLetters(
  style: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return {
    text: {
      graphic: Object.fromEntries(
        TEXT_ROLES.map((role) => {
          return [role, style];
        }),
      ),
    },
  };
}

/** The shelf under every theme its rules are checked with. */
export const SHELF_STAGE = makePresetStage<Input>({
  presetId: "retail-shelf-replenishment",
  Preset: RetailShelfReplenishment,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs", "md"],
      textRoles: ["secondary"],
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return makeClassicTheme({
        name: `wide-letters-${letterSpacing}`,
        semantic: _spaceLetters({ letterSpacing }),
      });
    }),
    makeClassicTheme({
      name: "large-wide-type",
      semantic: _spaceLetters({ size: "96px", letterSpacing: 0.4 }),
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
  ],
});

/** Only one good is chosen, so all three units of grain stay. */
const GRAIN_UNSELECTED: Input = {
  ...DEFAULT_INPUT,
  goods: DEFAULT_INPUT.goods.map((good) => {
    return good.id === "grain" ? { ...good, selectedUnits: 0 } : good;
  }),
};

/** One row as full as it gets, supplied and chosen from. */
const ONE_FULL_ROW: Input = {
  ...DEFAULT_INPUT,
  goods: [
    {
      ...DEFAULT_INPUT.goods[0],
      openingUnits: 1,
      incomingUnits: 4,
      selectedUnits: 2,
    },
  ],
};

/** Both people carry the longest name they can have. */
const LONG_ROLES: Input = {
  ...DEFAULT_INPUT,
  labels: {
    ...DEFAULT_INPUT.labels,
    retailer: "Neighbourhood corner store",
    shopper: "Household of five shopping",
  },
};

/** Every input the shelf's rules are checked with, by name. */
export const SHELF_INPUTS: ReadonlyArray<{ id: string; input: Input }> = [
  ...fixtures,
  { id: "grain-unselected", input: GRAIN_UNSELECTED },
  { id: "one-full-row", input: ONE_FULL_ROW },
  { id: "long-roles", input: LONG_ROLES },
];

/** The unit IDs that arrive, in the order they are loaded. */
export function getIncomingIds(input: Input): string[] {
  return input.goods.flatMap((good) => {
    return Array.from({ length: good.incomingUnits }, (_, index) => {
      return `${good.id}:${good.openingUnits + index}`;
    });
  });
}

/** The unit IDs that are chosen, in the order they are picked. */
export function getSelectedIds(input: Input): string[] {
  return input.goods.flatMap((good) => {
    return Array.from({ length: good.selectedUnits }, (_, index) => {
      return `${good.id}:${index}`;
    });
  });
}

/** One of the inputs above, by name. */
export function getShelfInput(name: string): Input {
  const entry = SHELF_INPUTS.find(propEq("id", name));
  if (!entry) {
    throw new Error(`No shelf input named ${name}`);
  }
  return entry.input;
}

/**
 * The theme to read places from. A hand-drawn line is a curve that keeps to
 * the same place, so its place is read from the smooth drawing.
 */
export function getSmoothThemeName(themeName: string): string {
  return ["rough-lines", "wildest-lines"].includes(themeName)
    ? "classic"
    : themeName;
}
