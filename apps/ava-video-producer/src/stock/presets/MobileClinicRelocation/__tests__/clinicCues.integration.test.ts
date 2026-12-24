/**
 * When things happen: the clinic closes, drives, opens, and only then the
 * roster says who has which slot. Each rule is checked under every theme.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { INPUTS } from "./clinicInputs";
import {
  draw,
  getFrames,
  getHighlightedSlots,
  getInkByData,
  getSitePoint,
  getStrongest,
  readClinic,
  readFrame,
  themeNames,
  type DrawnClinic,
} from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";

/** The least that something shows on the frame of its cue. */
const SEEN = 0.2;
const EXACT = 1e-9;

const [START, END] = INPUTS.default.sites.map(getSitePoint);
const DISTANCE = Math.hypot(END.x - START.x, END.y - START.y);

type ClinicOnFrame = DrawnClinic & {
  frame: number;
  /** How far the clinic is from the first site, along the road. */
  driven: number;
};

function _readClinics({
  frames,
  themeName,
}: Readonly<{
  frames: readonly number[];
  themeName: string;
}>): ClinicOnFrame[] {
  return frames.map((frame) => {
    const markup = draw({ frame, themeName, input: INPUTS.default });
    const clinic = readClinic(markup);
    const driven = Math.hypot(clinic.x - START.x, clinic.y - START.y);
    return { ...clinic, frame, driven };
  });
}

/** Checks that one figure of the clinic only ever goes one way. */
function _assertGoesOneWay({
  clinics,
  read,
  direction,
}: Readonly<{
  clinics: readonly ClinicOnFrame[];
  read: (clinic: ClinicOnFrame) => number;
  direction: 1 | -1;
}>): void {
  clinics.slice(1).forEach((clinic, index) => {
    const step = direction * (read(clinic) - read(clinics[index]));
    assert.ok(step >= -EXACT, `turns back by ${step} on f${clinic.frame}`);
  });
}

themeNames.forEach((themeName) => {
  test(`the setting is there on f12 and whole before the clinic folds: ${themeName}`, () => {
    const input = INPUTS.default;
    const early = readFrame({ frame: 11, themeName, input });
    assert.equal(early.ink.length + early.texts.length, 0, "f11 paints");
    const cue = readFrame({ frame: 12, themeName, input });
    ["data-clinic", "data-site-id"].forEach((name) => {
      const strongest = getStrongest(getInkByData({ ink: cue.ink, name }));
      assert.ok(strongest >= SEEN, `${name} at ${strongest} on f12`);
    });
    const [whole, still] = [38, 41].map((frame) => {
      return draw({ frame, themeName, input });
    });
    assert.equal(whole, still, "something still moves after f38");
  });
});

themeNames.forEach((themeName) => {
  test(`the clinic stands open and unchanged until f41: ${themeName}`, () => {
    const frames = getQuarterFrames({ from: 12, to: 41 });
    _readClinics({ themeName, frames }).forEach(({ frame, driven, awning }) => {
      assert.ok(driven <= EXACT, `moved on f${frame}`);
      assert.ok(Math.abs(awning - 1) <= EXACT, `${awning} open on f${frame}`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the awning folds in place from f42 and is closed by f50: ${themeName}`, () => {
    const frames = getQuarterFrames({ from: 41, to: 50 });
    const clinics = _readClinics({ themeName, frames });
    const onCue = clinics.find(({ frame }) => {
      return frame === 42;
    })!;
    assert.ok(onCue.awning < 1 - EXACT, "nothing folds on f42");
    _assertGoesOneWay({
      clinics,
      direction: -1,
      read: ({ awning }) => {
        return awning;
      },
    });
    clinics.forEach(({ frame, driven }) => {
      assert.ok(driven <= EXACT, `drives while folding on f${frame}`);
    });
    assert.ok(Math.abs(clinics[clinics.length - 1].awning) <= EXACT);
  });
});

themeNames.forEach((themeName) => {
  test(`the closed clinic drives from f50 and docks by f84: ${themeName}`, () => {
    const frames = getQuarterFrames({ from: 50, to: 102 });
    const clinics = _readClinics({ themeName, frames });
    const [stopped, , , , onCue] = clinics;
    assert.ok(stopped.driven <= EXACT, "drives before f50");
    assert.ok(onCue.driven > 0, "stands still on f51");
    _assertGoesOneWay({
      clinics,
      direction: 1,
      read: ({ driven }) => {
        return driven;
      },
    });
    const docked = clinics.find(({ driven }) => {
      return driven >= DISTANCE - EXACT;
    });
    assert.ok(docked && docked.frame <= 84, `docks on f${docked?.frame}`);
    clinics.forEach(({ frame, driven, awning }) => {
      assert.ok(driven <= DISTANCE + EXACT, `drives past it on f${frame}`);
      assert.ok(
        frame > docked.frame || Math.abs(awning) <= EXACT,
        `the awning is ${awning} open on the way on f${frame}`,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the awning opens at the dock, by f102, and stays: ${themeName}`, () => {
    const frames = getFrames({ from: 50, to: 179 });
    const clinics = _readClinics({ themeName, frames });
    const docked = clinics.findIndex(({ driven }) => {
      return driven >= DISTANCE - EXACT;
    });
    const parked = clinics.slice(docked);
    assert.ok(parked[1].awning > 0, "waits after docking");
    _assertGoesOneWay({
      clinics: parked,
      direction: 1,
      read: ({ awning }) => {
        return awning;
      },
    });
    parked.forEach(({ frame, awning, driven }) => {
      assert.ok(Math.abs(driven - DISTANCE) <= EXACT, `leaves on f${frame}`);
      assert.ok(
        frame < 102 || Math.abs(awning - 1) <= EXACT,
        `the awning is ${awning} open on f${frame}`,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`tags and the header line answer the dock: ${themeName}`, () => {
    const input = INPUTS.default;
    const names = ["data-booking", "data-slot-tag", "data-roster-rule"];
    const docked = getFrames({ from: 50, to: 84 }).find((frame) => {
      return readClinic(draw({ frame, themeName, input })).x >= END.x - EXACT;
    })!;
    assert.ok(docked, "never docks");
    getFrames({ from: docked - 3, to: docked }).forEach((frame) => {
      const { ink } = readFrame({ frame, themeName, input });
      names.forEach((name) => {
        const found = getInkByData({ ink, name });
        assert.equal(found.length, 0, `${name} is on f${frame}`);
      });
    });
    const [cue, whole, held] = [docked + 1, 102, 150].map((frame) => {
      return readFrame({ frame, themeName, input }).ink;
    });
    names.forEach((name) => {
      const strongest = getStrongest(getInkByData({ ink: cue, name }));
      assert.ok(strongest >= SEEN, `${name} at ${strongest} on its cue`);
      assert.deepEqual(
        getInkByData({ ink: whole, name }),
        getInkByData({ ink: held, name }),
        `${name} is not at full strength on f102`,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`totals come on f133 and then nothing moves: ${themeName}`, () => {
    const input = INPUTS.default;
    const { people, booked, unbooked, slots, open } = input.copy;
    const labels = [people, booked, unbooked, slots, open];
    const [early, cue] = [132, 133].map((frame) => {
      return readFrame({ frame, themeName, input }).texts;
    });
    labels.forEach((label) => {
      const isTotal = ({ label: words }: { label: string }): boolean => {
        return words === label;
      };
      assert.ok(!early.some(isTotal), `${label} is on f132`);
      const { opacity = 0 } = cue.find(isTotal)?.lines[0] ?? {};
      assert.ok(opacity >= SEEN, `${label} at ${opacity} on f133`);
    });
    // The longest loop fade a theme can name starts on f150.
    const settled = draw({ frame: 138, themeName, input });
    [150, 167, 179].forEach((frame) => {
      const later = draw({ frame, themeName, input });
      assert.equal(later, settled, `f${frame} differs from f138`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the globe has left before the clinic does: ${themeName}`, () => {
    const input = INPUTS["globe-default"];
    const read = (frame: number): number => {
      const { ink } = readFrame({ frame, themeName, input });
      return getStrongest(getInkByData({ ink, name: "data-globe" }));
    };
    assert.ok(read(12) >= SEEN, "no globe on f12");
    assert.equal(read(35), 1, "the globe is not whole on f35");
    [49, 50, 60, 84, 150].forEach((frame) => {
      assert.equal(read(frame), 0, `the globe is still there on f${frame}`);
    });
  });
});

type Window = Readonly<{ from: number; to: number; slots: string[] }>;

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
  Readonly<{ name: string; input: Input; windows: Window[] }>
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
      const { ink } = readFrame({ frame, input });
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
      const { ink } = readFrame({ frame, themeName, input });
      const expected = _getExpected({ windows, frame });
      assert.deepEqual(getHighlightedSlots(ink), expected, `f${frame}`);
      const isCue = windows.some(({ from }) => {
        return from === frame;
      });
      const isMiddle = [108, 118, 128].includes(frame);
      const least = isMiddle ? 1 : isCue ? SEEN : 0;
      const rings = getInkByData({ ink, name: "data-ring" });
      const strongest = getStrongest(rings);
      assert.ok(strongest >= least, `${strongest} on f${frame}`);
    });
  });
});

/** The frames on which a clip under a tempo of 0.8 is sampled at its latest. */
test("a slow tempo is settled by f150", () => {
  const [settled, last] = [150, 179].map((frame) => {
    return draw({ frame, themeName: "slow-tempo", input: INPUTS.default });
  });
  assert.equal(settled, last);
});

test("tempo changes the drive, the fold and the opening", () => {
  const read = (themeName: string): ClinicOnFrame[] => {
    return _readClinics({ themeName, frames: [45, 60, 90] });
  };
  const [slow, fast] = ["classic", "fast-tempo"].map(read);
  assert.ok(fast[0].awning < slow[0].awning, "the same fold");
  assert.ok(fast[1].driven > slow[1].driven, "the same drive");
  assert.ok(fast[2].awning > slow[2].awning, "the same opening");
});
