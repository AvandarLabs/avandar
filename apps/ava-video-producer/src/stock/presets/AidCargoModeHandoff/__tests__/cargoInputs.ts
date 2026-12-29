import { changedInput, DEFAULT_INPUT } from "../AidCargoModeHandoff.fixtures";
import type { Input } from "../AidCargoModeHandoff.schema";

type Mode = Input["carriers"][number]["mode"];
type Method = Input["transferMethod"];

/** Every order of carriers the schema allows. */
const ROUTES: Mode[][] = [
  ["boat", "truck"],
  ["boat", "cargo-bike"],
  ["truck", "cargo-bike"],
  ["cargo-bike", "truck"],
  ["boat", "truck", "cargo-bike"],
  ["boat", "cargo-bike", "truck"],
  ["truck", "cargo-bike", "truck"],
  ["cargo-bike", "truck", "cargo-bike"],
];

const SYMBOLS = ["grain", "blanket", "tool", "grain"] as const;

/** A load of up to four parcels with everyday names. */
function _makeParcels(numParcels: number): Input["parcels"] {
  return SYMBOLS.slice(0, numParcels).map((symbol, index) => {
    return { id: `parcel-${index}`, label: `Sample ${symbol} pack`, symbol };
  });
}

/** One order of carriers with one way to move the load between them. */
function _makeRouteInput({
  modes,
  transferMethod,
  numParcels,
}: Readonly<{
  modes: readonly Mode[];
  transferMethod: Method;
  numParcels: number;
}>): Input {
  return {
    ...DEFAULT_INPUT,
    carriers: modes.map((mode, index) => {
      return { id: `carrier-${index}`, mode, handoffLabel: `Example ${mode}` };
    }),
    parcels: _makeParcels(numParcels),
    transferMethod,
  };
}

/** Every legal order of carriers with every legal method, by name. */
function _makeRouteInputs(numParcels: number): Record<string, Input> {
  return Object.fromEntries(
    ROUTES.flatMap((modes) => {
      const methods: Method[] =
        modes[0] === "boat" ? ["hoist-and-cart", "handcart"] : ["handcart"];
      return methods.map((transferMethod) => {
        const name = `${modes.join("-")} by ${transferMethod}, ${numParcels}`;
        const input = _makeRouteInput({ modes, transferMethod, numParcels });
        return [name, input] as const;
      });
    }),
  );
}

/** Every route once with a single parcel and once with the most it may take. */
export const ROUTE_INPUTS: Record<string, Input> = {
  ..._makeRouteInputs(1),
  ..._makeRouteInputs(4),
};

const FULL_LOAD: Input = {
  ...DEFAULT_INPUT,
  parcels: _makeParcels(4),
};

function _withLabels({
  input,
  handoffLabel,
  receivingLabel,
}: Readonly<{
  input: Input;
  handoffLabel: string;
  receivingLabel: string;
}>): Input {
  return {
    ...input,
    receivingLabel,
    carriers: input.carriers.map((carrier) => {
      return { ...carrier, handoffLabel };
    }),
  };
}

const TWO_CARRIERS: Input = {
  ...FULL_LOAD,
  carriers: DEFAULT_INPUT.carriers.slice(1),
  transferMethod: "handcart",
  showParcelLabels: false,
};

/** The longest labels the schema takes, as words and as single letters. */
export const LABEL_INPUTS: Record<string, Input> = {
  "wide letters": _withLabels({
    input: FULL_LOAD,
    handoffLabel: "W".repeat(24),
    receivingLabel: "W".repeat(30),
  }),
  "wide letters, two carriers": _withLabels({
    input: TWO_CARRIERS,
    handoffLabel: "W".repeat(24),
    receivingLabel: "W".repeat(30),
  }),
  "at signs": _withLabels({
    input: FULL_LOAD,
    handoffLabel: "@".repeat(24),
    receivingLabel: "@".repeat(30),
  }),
  "whole words": _withLabels({
    input: FULL_LOAD,
    handoffLabel: "District transfer garage",
    receivingLabel: "Neighborhood receiving helpers",
  }),
  "whole words, two carriers": _withLabels({
    input: TWO_CARRIERS,
    handoffLabel: "District transfer garage",
    receivingLabel: "Neighborhood receiving helpers",
  }),
  "one long word": _withLabels({
    input: FULL_LOAD,
    handoffLabel: "Transshipmentwarehouse-1",
    receivingLabel: "Internationalreceivingcommunit",
  }),
};

/** The inputs that every rule is also checked with under every theme. */
export const THEMED_INPUTS: Record<string, Input> = {
  default: DEFAULT_INPUT,
  "full load": FULL_LOAD,
};

/** Every input of the preset's own tests, by name. */
export const INPUTS: Record<string, Input> = {
  ...THEMED_INPUTS,
  changed: changedInput,
  "road carriers, no labels": TWO_CARRIERS,
  ...ROUTE_INPUTS,
  ...LABEL_INPUTS,
};
