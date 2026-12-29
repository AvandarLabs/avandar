import type { RaceColumn, TiltedWindowSceneProps } from "../../scenes.types";

/** Inputs accepted by props. */
export type Props = TiltedWindowSceneProps & {
  pair: [RaceColumn, RaceColumn];
  width: number;
  height: number;
};
