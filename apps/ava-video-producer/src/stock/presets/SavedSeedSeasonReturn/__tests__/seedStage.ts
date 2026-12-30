import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { SavedSeedSeasonReturn } from "../SavedSeedSeasonReturn";
import { defaultInput, fixtures } from "../SavedSeedSeasonReturn.fixtures";
import { inputSchema, type Input } from "../SavedSeedSeasonReturn.schema";

/** Draws the preset under every theme its tests use. */
export const seedStage = makeCardStage<Input>({
  presetId: "saved-seed-season-return",
  Preset: SavedSeedSeasonReturn,
  inputSchema,
  typeSteps: ["xs", "md", "2xl"],
});

/** What moves the seed, the hand and the lid in a theme. */
function _getMoveTiming(themeName: string): string {
  const { tempo, travel } = seedStage.getTheme(themeName).semantic.motion;
  return JSON.stringify([tempo, travel]);
}

/** One theme for every way a theme can time a move, Classic first. */
export const MOVE_THEMES = seedStage.timingThemes.filter(
  (themeName, index, names) => {
    const timing = _getMoveTiming(themeName);
    return (
      names.findIndex((name) => {
        return _getMoveTiming(name) === timing;
      }) === index
    );
  },
);

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

function _withCrop(crop: Partial<Input["crop"]>): Input {
  return { ...defaultInput, crop: { ...defaultInput.crop, ...crop } };
}

/** Inputs by what each one shows. */
export const SEED_INPUTS = {
  /** 12, of which 4 are kept: 1 is lost, 2 are sown and 1 is still there. */
  default: defaultInput,
  /** Nothing is kept, and no number is shown. */
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** Two people and grain: 8.03, 3.01, 0.01 and 2.5. */
  changed: _getFixture("changed"),
  reserveAll: _getFixture("reserve-all"),
  allLost: _getFixture("all-reserve-lost"),
  zeroSowing: _getFixture("zero-sowing"),
  /** All is kept, 0.01 of 8.03 is lost and the rest is sown. */
  decimal: _getFixture("decimal"),
  noLossAllSown: _withCrop({ storageLossQuantity: 0, sownQuantity: 4 }),
  quantitiesOff: {
    ...defaultInput,
    cultivator: {
      ...defaultInput.cultivator,
      choiceLabel: "Keep seed for planting",
    },
    showQuantities: false,
  },
  /** Nearly all of the harvest is lost, and the least amount is sown. */
  tinySowing: _withCrop({
    harvestQuantity: 8.03,
    reservedQuantity: 8.03,
    storageLossQuantity: 8.02,
    sownQuantity: 0.01,
  }),
  /** The longest amounts, a unit of 12 characters and names of 28. */
  largest: {
    crop: {
      ...defaultInput.crop,
      label: "Fictional white haricots",
      unitLabel: "kg dry seeds",
      harvestQuantity: 10000,
      reservedQuantity: 8030.03,
      storageLossQuantity: 0.03,
      sownQuantity: 8029.99,
    },
    cultivator: {
      label: "Fictional growers of Oakmead",
      mode: "cooperative",
      choiceLabel: "Keep enough of it for next year's sowing",
    },
    seasons: {
      harvestLabel: "Harvest at the end of summer",
      storageLabel: "Winter months in the storage",
      plantingLabel: "Planting in the early spring",
    },
    balanceLabels: {
      currentUse: "Used in the household pantry",
      reserved: "Seed set aside after harvest",
      storageLoss: "Seed found spoiled in winter",
      sown: "Seed sown on the home ground",
      remaining: "Seed still in the clay crock",
    },
    evidenceLabel: "Fictional quantities, and no forecast of the next yield.",
    showQuantities: true,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export type SeedInputName = keyof typeof SEED_INPUTS;
/** All of these names, to go through every input. */
export const SEED_INPUT_NAMES = Object.keys(
  SEED_INPUTS,
) as readonly SeedInputName[];

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Frames that several tests of a file look at are only drawn once. */
const DRAWN = new Map<string, string>();

/** Draws one frame. */
export function drawSeed({
  input = SEED_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  const key = JSON.stringify([shot, input]);
  const drawn = DRAWN.get(key) ?? seedStage.draw({ input, ...shot });
  DRAWN.set(key, drawn);
  return drawn;
}

/**
 * The inputs with the widest and the narrowest shares, the ones that go
 * farthest and the ones next to a wall. The other inputs lie between them.
 */
const WIDEST_AND_NARROWEST: readonly SeedInputName[] = [
  "default",
  "reserveAll",
  "tinySowing",
];

/**
 * The themes to look at every move of an input in: all of them for the inputs
 * at the edges of what is possible, and Classic for those in between.
 */
export function getMoveThemes({
  name,
  themes,
}: Readonly<{ name: SeedInputName; themes: readonly string[] }>): string[] {
  return WIDEST_AND_NARROWEST.includes(name) ? [...themes] : ["classic"];
}

/** The dense input holds characters that the studio fonts do not have. */
export function getSeedThemes({
  name,
  themes,
}: Readonly<{ name: SeedInputName; themes: readonly string[] }>): string[] {
  return themes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
