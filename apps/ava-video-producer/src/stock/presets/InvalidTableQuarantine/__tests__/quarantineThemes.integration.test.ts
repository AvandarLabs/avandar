/** No theme can show a row change, or call the table readable, too early. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getQuarantineScheduleFromMotion,
  type QuarantineSchedule,
} from "../getQuarantineScheduleFromMotion";
import {
  getQuarantineStateFromFrame,
  type QuarantineState,
} from "../getQuarantineStateFromFrame";
import {
  drawQuarantine,
  getMotionFromThemeName,
  getQuarterFrames,
  INPUTS,
  THEME_SOURCES,
  type InputName,
} from "./quarantineStage";

const THEME_NAMES = Object.keys(THEME_SOURCES);
/** Reading time the finished picture keeps before the loop fade. */
const HOLD = 12;
const FRAMES = getQuarterFrames({ from: 0, to: 180 });

function _getSchedule(themeName: string): QuarantineSchedule {
  return getQuarantineScheduleFromMotion(getMotionFromThemeName(themeName));
}

function _getStates({
  themeName,
  name,
}: Readonly<{ themeName: string; name: InputName }>): QuarantineState[] {
  const motion = getMotionFromThemeName(themeName);
  return FRAMES.map((frame) => {
    return getQuarantineStateFromFrame({ frame, input: INPUTS[name], motion });
  });
}

test("the steps keep their cues under classic", () => {
  assert.deepEqual(_getSchedule("classic"), {
    closing: { from: 15, to: 28 },
    attempt: { from: 29, to: 47 },
    staging: { from: 78, to: 111 },
    commitAt: 112,
    opening: { from: 122, to: 145 },
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`every step waits for the last and the end holds under ${themeName}`, () => {
    const schedule = _getSchedule(themeName);
    const { closing, attempt, staging, commitAt, opening } = schedule;
    const cues = [
      closing.from,
      closing.to,
      attempt.from,
      attempt.to,
      staging.from,
      staging.to,
      commitAt,
      opening.from,
      opening.to,
    ];
    cues.forEach((cue, index) => {
      assert.ok(index === 0 || cue >= cues[index - 1], cues.join(" "));
    });
    assert.ok(commitAt < opening.from);
    assert.ok(opening.to <= 146, `readable at ${opening.to}`);
    const loopFade = 180 - getMotionFromThemeName(themeName).loopFade.graphic;
    assert.ok(opening.to + HOLD <= loopFade, `${opening.to} of ${loopFade}`);
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`reads open on the frame the shutter is clear, and not before, under ${themeName}`, () => {
    const { closing, staging, opening } = _getSchedule(themeName);
    _getStates({ themeName, name: "changed" }).forEach((state, index) => {
      const frame = FRAMES[index];
      const label = `f${frame}: ${state.cover}`;
      if (frame > closing.from) {
        assert.equal(state.cover === 0, frame >= opening.to, label);
        assert.equal(state.isReadable, state.cover === 0, label);
      }
      const isClosed = frame >= closing.to && frame <= opening.from;
      assert.equal(state.cover === 1, isClosed, label);
      assert.ok((state.staging ?? 0) < 1 || frame >= staging.to, label);
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`rows change only behind a closed shutter under ${themeName}`, () => {
    const { opening } = _getSchedule(themeName);
    const { originalRows, reload } = INPUTS.changed;
    const states = _getStates({ themeName, name: "changed" });
    states.forEach((state, index) => {
      const label = `f${FRAMES[index]}`;
      const last = states[index - 1] ?? state;
      const isOpening = FRAMES[index] > opening.from;
      assert.ok(state.cover >= 0 && state.cover <= 1, label);
      assert.ok(
        isOpening ? state.cover <= last.cover : state.cover >= last.cover,
        label,
      );
      assert.ok(state.staging === undefined || state.cover === 1, label);
      if (state.cover < 1) {
        assert.deepEqual(state.rows, isOpening ? reload.rows : originalRows);
      }
      assert.ok(!state.isReadable || state.cover === 0, label);
    });
    assert.ok(states.at(-1)!.isReadable);
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`a table that is not reloaded never opens under ${themeName}`, () => {
    const { closing } = _getSchedule(themeName);
    (["failed-no-reload", "completed-no-reload"] as const).forEach((name) => {
      _getStates({ themeName, name }).forEach((state, index) => {
        const frame = FRAMES[index];
        assert.equal(state.isReadable, frame < closing.from, `f${frame}`);
        assert.ok(frame < closing.to || state.cover === 1, `f${frame}`);
        assert.ok(!state.isCommitted && state.staging === undefined);
      });
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the finished picture stays still under ${themeName}`, () => {
    const { opening } = _getSchedule(themeName);
    const last =
      180 - getMotionFromThemeName(themeName).loopFade.graphic - 0.25;
    const draw = (frame: number): string => {
      return drawQuarantine({ frame, input: INPUTS.default, themeName });
    };
    const settled = draw(opening.to);
    assert.notEqual(draw(opening.to - 0.01), settled);
    [opening.to + 0.25, opening.to + 5, last].forEach((frame) => {
      assert.equal(draw(frame), settled, `f${frame}`);
    });
  });
});
