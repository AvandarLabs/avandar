/**
 * The way of the clinic: it closes, drives, docks and opens, in this order.
 * Each rule is checked under every theme.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { INPUTS } from "./clinicInputs";
import {
  draw,
  EXACT,
  getFrames,
  getSitePoint,
  readClinic,
  themeNames,
  type DrawnClinic,
} from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";

/** The usual road beside the shortest roster, which has no say in the way. */
const INPUT: Input = {
  ...INPUTS["no-ledger"],
  slots: INPUTS.default.slots.slice(0, 1),
  people: INPUTS.default.people.slice(0, 1),
};

const [START, END] = INPUT.sites.map(getSitePoint);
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
    const markup = draw({ frame, themeName, input: INPUT });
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
    const onCue = clinics.find(propEq("frame", 42))!;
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
