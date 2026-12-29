/** Which pairs light up, and when: in turn, or in groups if there are many. */
import assert from "node:assert/strict";
import test from "node:test";
import { INPUTS } from "./clinicInputs";
import {
  getFrames,
  getHighlightedSlots,
  getInkByData,
  getStrongest,
  readInk,
  SEEN,
  themeNames,
} from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";
import { propEq } from "@avandar/utils";

type Window = { from: number; to: number; slots: string[] };

/** What has to be emphasized on one frame, by the windows of an input. */
function _getExpected({
  windows,
  frame,
}: Readonly<{ windows: readonly Window[]; frame: number }>): string[] {
  return windows.flatMap(({ from, to, slots }) => {
    return frame >= from && frame <= to ? slots : [];
  });
}

const PAIRS: Array<
  Readonly<{ name: string; input: Input; windows: Array<Readonly<Window>> }>
> = [
  {
    name: "three pairs, one after the other",
    input: INPUTS.default,
    windows: [
      { from: 103, to: 112, slots: ["s1"] },
      { from: 113, to: 122, slots: ["s2"] },
      { from: 123, to: 132, slots: ["s3"] },
    ],
  },
  {
    name: "one pair",
    input: INPUTS["last-slot-only"],
    windows: [{ from: 103, to: 112, slots: ["slot 5"] }],
  },
  {
    name: "a pair in a slot with an empty ID",
    input: INPUTS["empty-ids"],
    windows: [{ from: 103, to: 112, slots: [""] }],
  },
  {
    name: "four pairs in two groups",
    input: INPUTS["most-rows"],
    windows: [
      { from: 103, to: 117, slots: ["slot 0", "slot 1", "slot 2"] },
      { from: 118, to: 132, slots: ["slot 3"] },
    ],
  },
  {
    name: "six pairs in two groups",
    input: INPUTS["rotated-words"],
    windows: [
      { from: 103, to: 117, slots: ["slot 0", "slot 1", "slot 2"] },
      { from: 118, to: 132, slots: ["slot 3", "slot 4", "slot 5"] },
    ],
  },
  { name: "nobody booked", input: INPUTS.changed, windows: [] },
];

PAIRS.forEach(({ name, input, windows }) => {
  test(`pairs light up in turn: ${name}`, () => {
    getFrames({ from: 84, to: 150 }).forEach((frame) => {
      const ink = readInk({ frame, input });
      assert.deepEqual(
        getHighlightedSlots(ink).sort(),
        _getExpected({ windows, frame }).sort(),
        `f${frame}`,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`each pair lights up on its cue and is out on the next: ${themeName}`, () => {
    const input = INPUTS.default;
    const { windows } = PAIRS[0];
    const frames = [102, 103, 108, 112, 113, 118, 122, 123, 128, 132, 133];
    frames.forEach((frame) => {
      const ink = readInk({ frame, themeName, input });
      const expected = _getExpected({ windows, frame });
      assert.deepEqual(getHighlightedSlots(ink), expected, `f${frame}`);
      const isCue = windows.some(propEq("from", frame));
      const isMiddle = [108, 118, 128].includes(frame);
      const least = isMiddle ? 1 : isCue ? SEEN : 0;
      const rings = getInkByData({ ink, name: "data-ring" });
      const strongest = getStrongest(rings);
      assert.ok(strongest >= least, `${strongest} on f${frame}`);
    });
  });
});
