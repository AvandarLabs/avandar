import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { BarRaceInput } from "../../presets/BarRace/BarRace.schema";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** What the Bar Race renderer draws from. */
export type Props = GraphicProps & {
  input: BarRaceInput;
};
/** One authored bar. Its position in the list identifies it, not its name. */
export type RaceBar = BarRaceInput["bars"][number];
/** The theme's motion at its own tempo. */
export type BarRaceMotion = ReturnType<
  typeof GraphicThemeHooks.useGraphicMotion
>;
/** The colors one bar is painted in. */
export type BarColors = Readonly<{
  /** Its body, as the author chose it. */
  body: string;
  /** Its marks, lines and outline, which have to show on the ground. */
  mark: string;
  /** Its value, which has to be read on the ground. */
  value: string;
}>;
/** How far the bars have grown, and how far the race has come, from 0 to 1. */
export type RaceProgress = Readonly<{ t: number; enter: number }>;
