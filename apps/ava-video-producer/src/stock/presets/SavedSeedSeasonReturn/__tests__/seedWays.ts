import { propGt } from "@avandar/utils";
import { getMarkedInk, type SeedPlace } from "./seedReadings";
import {
  getMoveThemes,
  SEED_INPUT_NAMES,
  SEED_INPUTS,
  type SeedInputName,
} from "./seedStage";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../SavedSeedSeasonReturn.schema";

/** The themes that draw lines and letters at their largest. */
export const LARGEST_THEMES = [
  "classic",
  "heavy-lines",
  "thickest-lines",
  "classic-type-96-spaced-0.4",
  "inter-studio-type-40-spaced-0.24",
  "widest-tracking-inter-studio",
];

/** One transfer, with the frames it is held to. */
type Carry = { place: SeedPlace; leaves: number; lands: number };

/** The transfers an input calls for, with the frames they are held to. */
function _listCarries({ crop }: Input): Carry[] {
  return [
    {
      amount: crop.reservedQuantity,
      place: "stored" as const,
      leaves: 24,
      lands: 48,
    },
    {
      amount: crop.storageLossQuantity,
      place: "lost" as const,
      leaves: 74,
      lands: 100,
    },
    {
      amount: crop.sownQuantity,
      place: "sown" as const,
      leaves: 124,
      lands: 144,
    },
  ].filter(propGt("amount", 0));
}

/** Every input with its name. */
export function getSeedInputs(): Array<{ name: SeedInputName; input: Input }> {
  return SEED_INPUT_NAMES.map((name) => {
    return { name, input: SEED_INPUTS[name] };
  });
}

/** Looks at each carry of each input under some themes. */
export function forEachCarry({
  themes,
  check,
}: Readonly<{
  themes: readonly string[];
  check: (
    options: Carry & { name: SeedInputName; input: Input; themeName: string },
  ) => void;
}>): void {
  getSeedInputs().forEach(({ name, input }) => {
    getMoveThemes({ name, themes }).forEach((themeName) => {
      _listCarries(input).forEach((carry) => {
        check({ ...carry, name, input, themeName });
      });
    });
  });
}

/** The lines of the vessels and the lid, without what lies in them. */
export function getWalls(markup: string): Ink[] {
  return ["data-seed-jar", "data-loss-tray", "data-jar-lid"].flatMap((name) => {
    return getMarkedInk({ markup, name });
  });
}

/** Small boxes along the painted arm that reaches, as wide as its line. */
export function getArmPoints(markup: string): Box[] {
  const [, tag] = markup.match(/data-seed-hand="[^"]*">(<line[^>]*>)/) ?? [];
  if (!tag) {
    return [];
  }
  const [x1, y1, x2, y2, width] = ["x1", "y1", "x2", "y2", "stroke-width"].map(
    (name) => {
      return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    },
  );
  return Array.from({ length: 41 }, (_, step) => {
    const x = x1 + ((x2 - x1) * step) / 40;
    const y = y1 + ((y2 - y1) * step) / 40;
    return {
      left: x - width / 2,
      right: x + width / 2,
      top: y - width / 2,
      bottom: y + width / 2,
    };
  });
}
