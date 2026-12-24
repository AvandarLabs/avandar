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
/** How far the bars have grown, and how far the race has come, from 0 to 1. */
export type RaceProgress = Readonly<{ t: number; enter: number }>;
