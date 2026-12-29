import assert from "node:assert/strict";
import test from "node:test";
import { getArmCounts } from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getArmsFromMarkup } from "./getArmsFromMarkup";
import {
  REHEARSAL_INPUTS,
  REHEARSAL_NAMES,
  rehearsalStage,
} from "./rehearsalStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../SchoolTransitionRehearsal.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getMarkedPoint,
  getTheme,
  timingThemes,
} = rehearsalStage;

/** How far a person's shoulder is under the middle of their head. */
const NECK = 35;
/** An arm as long as those of a person this tall. */
const ARM_LENGTH = 52;

function _getHandle(shot: Readonly<Shot<Input>>): { x: number; y: number } {
  return getMarkedPoint({
    ...shot,
    name: "data-locker-handle",
    x: "cx",
    y: "cy",
  })!;
}

function _getHand(
  shot: Readonly<Shot<Input>>,
): { x: number; y: number } | undefined {
  return getMarkedPoint({
    ...shot,
    name: "data-locker-hand",
    x: "data-hand-x",
    y: "data-hand-y",
  });
}

/** How far the hand is from the handle, or infinitely far when it hangs. */
function _getMiss(shot: Readonly<Shot<Input>>): number {
  const [hand, handle] = [_getHand(shot), _getHandle(shot)];
  return hand
    ? Math.hypot(hand.x - handle.x, hand.y - handle.y)
    : Number.POSITIVE_INFINITY;
}

function _getAngle(shot: Readonly<Shot<Input>>): number {
  return getMarkedPoint({
    ...shot,
    name: "data-door-angle",
    x: "data-door-angle",
    y: "data-door-angle",
  })!.x;
}

function _getDoorWidth(shot: Readonly<Shot<Input>>): number {
  const box = getMarkedBox({ ...shot, name: "data-locker-door" })!;
  return box.right - box.left;
}

function _getPersonX({
  name,
  ...shot
}: Readonly<
  Shot<Input> & Readonly<{ name: "learner" | "companion" }>
>): number {
  return getMarkedPoint({ ...shot, name: `data-${name}`, x: "cx", y: "cy" })!.x;
}

/** What each step's card says about it: upcoming, active or done. */
function _getStepStates(shot: Readonly<Shot<Input>>): string[] {
  return [...drawShot(shot).matchAll(/data-step-state="(\w+)"/g)].map(
    ([, state]) => {
      return state;
    },
  );
}

/** The frame on which the learner is in the doorway. */
function _getArrival(themeName: string): number {
  return 76 + Math.min(36, rehearsalStage.getMotion(themeName).scale(36));
}

test("the hand is on the handle at f52, while the door is still shut", () => {
  REHEARSAL_NAMES.forEach((name) => {
    const input = REHEARSAL_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const shot = { frame: 52, input, themeName };
      const where = `${name} ${themeName}`;
      assert.ok(_getMiss(shot) <= 2, where);
      [12, 40, 52, 53].forEach((frame) => {
        assert.equal(_getAngle({ ...shot, frame }), 0, `${where} f${frame}`);
      });
    });
    const width = _getDoorWidth({ frame: 52, input });
    assert.ok(Math.abs(width - 110) <= 2.5, `${name} ${width}`);
  });
});

test("the hand keeps the handle while the door swings, on one arm's length", () => {
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 52, to: 65 }).forEach((frame) => {
      const shot = { frame, themeName };
      const where = `${themeName} f${frame}`;
      assert.ok(_getMiss(shot) <= 0.5, where);
      const head = getMarkedPoint({
        ...shot,
        name: "data-learner",
        x: "cx",
        y: "cy",
      })!;
      const handle = _getHandle(shot);
      const reach = Math.hypot(handle.x - head.x, handle.y - head.y - NECK);
      assert.ok(reach <= ARM_LENGTH, `${where} ${reach}`);
    });
  });
});

test("both people have two arms on every quarter frame, however they are drawn", () => {
  const themes = [...timingThemes, "avandar", "figtree-studio", "inter-studio"];
  (["default", "changed"] as const).forEach((name) => {
    const input = REHEARSAL_INPUTS[name];
    themes.forEach((themeName) => {
      getQuarterFrames({ from: 40, to: 116 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const markup = drawShot(shot);
        const where = `${name} ${themeName} f${frame}`;
        (["learner", "companion"] as const).forEach((who) => {
          const { person, numLoose } = getArmsFromMarkup({ markup, who });
          const total = person.ownArms.length + person.addedArms.length;
          assert.deepEqual(
            { total, numLoose, ...getArmCounts(person) },
            { total: 2, numLoose: 0, clear: 2, apart: 2 },
            `${where} ${who}`,
          );
        });
        if (frame >= 52 && frame <= 65) {
          const { person } = getArmsFromMarkup({ markup, who: "learner" });
          const { x, y, scaleX } = person.place;
          const hand = person.addedArms[0].at(-1)!;
          const handle = _getHandle(shot);
          const miss = Math.hypot(
            x + hand.x * scaleX - handle.x,
            y + hand.y * scaleX - handle.y,
          );
          assert.ok(miss <= 0.5, `${where} holds the handle`);
        }
      });
    });
  });
});

test("the door turns one way to 83 degrees and stays there", () => {
  timingThemes.forEach((themeName) => {
    const angles = getQuarterFrames({ from: 53, to: 65 }).map((frame) => {
      return _getAngle({ frame, themeName });
    });
    angles.slice(1).forEach((angle, index) => {
      assert.ok(angle >= angles[index], themeName);
    });
    assert.ok(_getAngle({ frame: 54.5, themeName }) > 0, `${themeName} starts`);
    [64, 75, 100, 150, 167].forEach((frame) => {
      assert.equal(
        _getAngle({ frame, themeName }),
        83,
        `${themeName} f${frame}`,
      );
    });
  });
  const width = _getDoorWidth({ frame: 150 });
  assert.ok(Math.abs(width - 13.4) <= 2.5, String(width));
});

test("the inside of the locker shows only once the door has moved", () => {
  const getInside = (frame: number) => {
    return getMarkedInk({ frame, name: "data-locker-inside" });
  };
  [20, 41, 52, 53].forEach((frame) => {
    assert.deepEqual(getInside(frame), [], `f${frame}`);
  });
  [64, 110, 150].forEach((frame) => {
    assert.ok(getInside(frame).length >= 4, `f${frame}`);
    getInside(frame).forEach(({ opacity }) => {
      assert.ok(opacity >= 0.9, `f${frame}`);
    });
  });
});

test("the hand lets go after the door has settled, and not at once", () => {
  timingThemes.forEach((themeName) => {
    const misses = getQuarterFrames({ from: 65, to: 76 }).map((frame) => {
      return _getMiss({ frame, themeName });
    });
    misses.slice(1).forEach((miss, index) => {
      assert.ok(miss >= misses[index] - 1e-6, themeName);
    });
    assert.equal(misses.at(-1), Number.POSITIVE_INFINITY, themeName);
  });
  const partway = _getMiss({ frame: 69 });
  assert.ok(partway > 2 && partway < 80, String(partway));
});

test("each step is ticked when it is done, and the second waits for its turn", () => {
  timingThemes.forEach((themeName) => {
    const arrival = _getArrival(themeName);
    const getStates = (frame: number) => {
      return _getStepStates({ frame, themeName });
    };
    [12, 29, 52, 64].forEach((frame) => {
      assert.deepEqual(
        getStates(frame),
        ["active", "upcoming"],
        `${themeName} f${frame}`,
      );
    });
    assert.deepEqual(getStates(75), ["done", "upcoming"], themeName);
    assert.deepEqual(getStates(76), ["done", "active"], themeName);
    assert.deepEqual(getStates(arrival - 0.25), ["done", "active"], themeName);
    [arrival, 112, 150].forEach((frame) => {
      assert.deepEqual(getStates(frame), ["done", "done"], themeName);
    });
  });
  const getTicks = (frame: number) => {
    return getMarkedInk({ frame, name: "data-step-tick" });
  };
  assert.deepEqual(getTicks(64), []);
  assert.ok(getTicks(75).length > 0);
  assert.ok(getTicks(150).length > getTicks(75).length);
  getTicks(150).forEach(({ opacity }) => {
    assert.ok(opacity >= 0.9);
  });
});

test("without the strip nothing of it is painted, and the rest is the same", () => {
  const parts = [
    "data-person",
    "data-locker",
    "data-classroom",
    "data-locker-hand",
    "data-support-gesture",
    "data-footprint",
    "data-choice-mark",
  ];
  [20, 52, 60, 75, 96, 112, 150].forEach((frame) => {
    const input = REHEARSAL_INPUTS.stripOff;
    const markup = drawShot({ frame, input });
    assert.doesNotMatch(markup, /data-(?:practice-strip|step)/, `f${frame}`);
    parts.forEach((name) => {
      assert.deepEqual(
        getMarkedInk({ frame, input, name }),
        getMarkedInk({ frame, input: REHEARSAL_INPUTS.changed, name }),
        `f${frame} ${name}`,
      );
    });
  });
});

test("the learner's way is the same whatever the companion does", () => {
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 12, to: 130 }).forEach((frame) => {
      const [apart, together] = [
        REHEARSAL_INPUTS.default,
        { ...REHEARSAL_INPUTS.default, finalStepSupport: "alongside" } as const,
      ].map((input) => {
        return _getPersonX({ frame, input, themeName, name: "learner" });
      });
      assert.equal(apart, together, `${themeName} f${frame}`);
    });
  });
});

test("a companion who stands back stops by f96, while the learner goes on", () => {
  timingThemes.forEach((themeName) => {
    const arrival = _getArrival(themeName);
    const getX = (options: {
      frame: number;
      name: "learner" | "companion";
    }) => {
      return _getPersonX({ ...options, themeName });
    };
    [96, 104, 112, 150].forEach((frame) => {
      assert.equal(getX({ frame, name: "companion" }), 510, themeName);
    });
    if (arrival > 90) {
      const settled = 78 + (arrival - 76) / 2;
      assert.equal(getX({ frame: settled, name: "companion" }), 510, themeName);
      assert.ok(getX({ frame: settled, name: "learner" }) < 720, themeName);
    }
    const [back, along] = [
      REHEARSAL_INPUTS.default,
      REHEARSAL_INPUTS.changed,
    ].map((input) => {
      return _getPersonX({ frame: 112, input, themeName, name: "companion" });
    });
    assert.equal(getX({ frame: 112, name: "learner" }), 730, themeName);
    assert.ok(730 - along < 0.6 * (730 - back), `${themeName} nearer`);
  });
});

test("only a companion who comes along holds out a hand, at the end", () => {
  const getHand = (shot: Readonly<Shot<Input>>) => {
    return getMarkedInk({ ...shot, name: "data-support-gesture" });
  };
  getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
    assert.deepEqual(getHand({ frame }), [], `f${frame}`);
  });
  const input = REHEARSAL_INPUTS.changed;
  assert.deepEqual(getHand({ frame: 95, input }), []);
  assert.ok(getHand({ frame: 112, input }).length > 0);
});

test("the choice turns to the accent when the companion has done what it says", () => {
  timingThemes.forEach((themeName) => {
    const arrival = _getArrival(themeName);
    const { accent } = getTheme(themeName).semantic.color;
    const getColors = (shot: Readonly<Shot<Input>>) => {
      return getMarkedInk({
        ...shot,
        themeName,
        name: "data-choice-mark",
      }).map(({ color, opacity }) => {
        return { color, opacity };
      });
    };
    const cues = [
      [REHEARSAL_INPUTS.default, 78 + (arrival - 76) / 2],
      [REHEARSAL_INPUTS.changed, arrival],
    ] as const;
    cues.forEach(([input, cue]) => {
      [20, 75, cue - 0.25].forEach((frame) => {
        const colors = getColors({ frame, input });
        assert.ok(colors.length > 0, themeName);
        colors.forEach(({ color }) => {
          assert.notEqual(color, accent, `${themeName} f${frame}`);
        });
      });
      [cue, 112, 150].forEach((frame) => {
        getColors({ frame, input }).forEach(({ color, opacity }) => {
          assert.equal(color, accent, `${themeName} f${frame}`);
          assert.ok(opacity >= 0.9, themeName);
        });
      });
    });
  });
});

test("footprints stay behind the learner, and are left out on request", () => {
  const getPrints = (shot: Readonly<Shot<Input>>) => {
    return getMarkedInk({ ...shot, name: "data-footprint" });
  };
  const input = REHEARSAL_INPUTS.changed;
  getQuarterFrames({ from: 12, to: 130 }).forEach((frame) => {
    const learnerX = _getPersonX({ frame, input, name: "learner" });
    getPrints({ frame, input }).forEach(({ right }) => {
      assert.ok(right <= learnerX, `f${frame}`);
    });
  });
  assert.deepEqual(getPrints({ frame: 76, input }), []);
  assert.ok(getPrints({ frame: 150, input }).length >= 5);
  assert.deepEqual(getPrints({ frame: 150 }), []);
});

test("everything has settled by f150", () => {
  REHEARSAL_NAMES.forEach((name) => {
    const input = REHEARSAL_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawShot({ frame: 150, input, themeName });
      [112, 120, 160, 167].forEach((frame) => {
        assert.equal(
          drawShot({ frame, input, themeName }),
          settled,
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});
