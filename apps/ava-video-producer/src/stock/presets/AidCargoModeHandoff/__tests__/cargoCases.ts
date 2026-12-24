import { INPUTS, LABEL_INPUTS, THEMED_INPUTS } from "./cargoInputs";
import { themeNames } from "./cargoStage";
import type { Input } from "../AidCargoModeHandoff.schema";

/** One clip whose picture is checked. */
export type PlacedCase = { name: string; themeName: string; input: Input };

const CLASSIC_CASES: PlacedCase[] = Object.entries(INPUTS).map(
  ([name, input]) => {
    return { name: `classic, ${name}`, themeName: "classic", input };
  },
);
const THEMED_CASES: PlacedCase[] = themeNames.flatMap((themeName) => {
  return Object.entries(THEMED_INPUTS).map(([name, input]) => {
    return { name: `${themeName}, ${name}`, themeName, input };
  });
});
/** Long labels where the theme also asks for more room than usual. */
const SPACIOUS_CASES: PlacedCase[] = [
  "data-line-height-3.5",
  "widest-tracking-tall",
  "widest-tracking-inter-studio",
  "font-step-xs-at-36",
  "font-step-md-at-96",
  "thickest-lines",
].flatMap((themeName) => {
  return ["whole words", "wide letters"].map((name) => {
    const input = LABEL_INPUTS[name];
    return { name: `${themeName}, ${name}`, themeName, input };
  });
});
/** Every input in Classic, and theme extremes with usual and long words. */
export const PLACED_CASES = [
  ...CLASSIC_CASES,
  ...THEMED_CASES,
  ...SPACIOUS_CASES,
];
