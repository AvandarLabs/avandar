import { prop } from "@avandar/utils";
import { ROUTE_INPUTS, THEMED_INPUTS } from "./cargoInputs";
import { TIMED_THEMES, type CargoFrame } from "./cargoStage";
import type { Input } from "../AidCargoModeHandoff.schema";

/** The frames on which equipment moves the load to the next carrier. */
export const TRANSFERS = [
  { from: 33, to: 62 },
  { from: 85, to: 117 },
];

/** The frames on which that carrier then drives. */
export const DRIVES = [
  { from: 63, to: 84 },
  { from: 118, to: 140 },
];

/** Where the middle of a parcel is while it stands on a carrier. */
export const SEAT_Y = 300;

/** What a cue paints at least on its own frame. */
export const VISIBLE = 0.25;

/** One clip whose timing is checked. */
export type TimedCase = { name: string; themeName: string; input: Input };

/** Two loads under every timing, and every route under Classic's. */
export const TIMED_CASES: TimedCase[] = [
  ...TIMED_THEMES.flatMap((themeName) => {
    return Object.entries(THEMED_INPUTS).map(([name, input]) => {
      return { themeName, input, name: `${themeName}, ${name}` };
    });
  }),
  ...Object.entries(ROUTE_INPUTS).map(([name, input]) => {
    return { themeName: "classic", input, name: `classic, ${name}` };
  }),
];

/** How much of the equipment shows on a frame. 0 without any. */
export function getStrongest({ equipment }: Readonly<CargoFrame>): number {
  return Math.max(0, ...equipment.map(prop("opacity")));
}
