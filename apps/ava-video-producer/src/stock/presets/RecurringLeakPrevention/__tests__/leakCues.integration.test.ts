import assert from "node:assert/strict";
import test from "node:test";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getResult,
  getTextOpacity,
  LEAK_INPUTS,
  LEAK_NAMES,
  leakStage,
} from "./leakStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../RecurringLeakPrevention.schema";
import { prop } from "@avandar/utils";

const { getMarkedBox, getMarkedInk, getMarkedPoint, timingThemes } = leakStage;
const JOINT = { x: 480, y: 260 };

/** Words of an input that must not be mistaken for each other. */
const NAMED: Input = {
  ...LEAK_INPUTS.default,
  labels: { ...LEAK_INPUTS.default.labels, repair: "Generic phase word" },
};

function _isPainted(
  shot: Readonly<Shot<Input> & Readonly<{ name: string }>>,
): boolean {
  return getMarkedInk(shot).length > 0;
}

function _getHand(shot: Readonly<Shot<Input>>) {
  return getMarkedPoint({
    ...shot,
    name: "data-repair-hand",
    x: "cx",
    y: "cy",
  })!;
}

test("the tray is in its place at f48 and stays there", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const [seated, ...later] = [48, 61, 90, 130, 165].map((frame) => {
        return getMarkedBox({
          frame,
          input,
          themeName,
          name: "data-catch-tray",
        })!;
      });
      const where = `${name} ${themeName}`;
      assert.ok(seated.left < JOINT.x - 20, where);
      assert.ok(seated.right > JOINT.x + 20, where);
      later.forEach((box) => {
        assert.deepEqual(box, seated, where);
      });
    });
  });
});

test("the drops end at the tray's edge while the outlet runs on", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    getQuarterFrames({ from: 48, to: 62 }).forEach((frame) => {
      const shot = { frame, input };
      const where = `${name} f${frame}`;
      const tray = getMarkedBox({ ...shot, name: "data-catch-tray" })!;
      const drops = getMarkedInk({ ...shot, name: "data-side-leak" });
      assert.ok(drops.length > 0, where);
      drops.forEach((drop) => {
        assert.ok(drop.bottom <= tray.top + 0.5, where);
        assert.ok(drop.left > tray.left && drop.right < tray.right, where);
      });
      const flow = getMarkedBox({ ...shot, name: "data-outlet-flow" })!;
      assert.ok(flow.bottom >= 420, where);
    });
  });
});

test("no drop jumps, however the tray comes under it", () => {
  const getDrops = (frame: number): number[] => {
    return getMarkedInk({ frame, name: "data-side-leak" }).map(
      ({ top, bottom }) => {
        return (top + bottom) / 2;
      },
    );
  };
  getQuarterFrames({ from: 14, to: 61 }).forEach((frame) => {
    const laterDrops = getDrops(frame + 0.25);
    getDrops(frame).forEach((y) => {
      const isKept = laterDrops.some((later) => {
        return later >= y && later - y <= 4;
      });
      assert.ok(isKept || y > 410, `f${frame} ${y}`);
    });
  });
});

test("both streams die down from f62 on and are gone from f72 to f108", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      assert.ok(
        _isPainted({ ...shot, frame: 64, name: "data-outlet-flow" }),
        where,
      );
      assert.ok(
        _isPainted({ ...shot, frame: 64, name: "data-side-leak" }),
        where,
      );
      [72, 76, 90, 107].forEach((frame) => {
        ["data-outlet-flow", "data-side-leak"].forEach((mark) => {
          assert.ok(
            !_isPainted({ ...shot, frame, name: mark }),
            `${where} f${frame} ${mark}`,
          );
        });
      });
    });
  });
  const lengths = [61, 64, 66, 68].map((frame) => {
    const { left, bottom } = getUnion(
      getMarkedInk({ frame, name: "data-outlet-flow" }),
    )!;
    return bottom - left;
  });
  lengths.slice(1).forEach((length, index) => {
    assert.ok(length < lengths[index], "the water runs out of the pipe");
  });
});

test("water comes back only for a test, and drops only if it still leaks", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [120, 130, 145, 150, 165].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const flow = getMarkedBox({ ...shot, name: "data-outlet-flow" });
        assert.equal(Boolean(flow), input.retest !== "not-tested", where);
        assert.ok(!flow || (flow.left <= 240 && flow.bottom >= 420), where);
        assert.equal(
          _isPainted({ ...shot, name: "data-side-leak" }),
          input.retest === "still-leaking",
          where,
        );
      });
    });
  });
});

test("the hand is not at the joint at f76, on it at f90, and gone at f120", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const [before, seated, during, after] = [76, 101, 90, 120].map(
        (frame) => {
          const { x, y } = _getHand({ frame, input, themeName });
          return Math.hypot(x - JOINT.x, y - JOINT.y);
        },
      );
      const where = `${name} ${themeName}`;
      assert.ok(before > 80, where);
      assert.ok(during <= 30, where);
      assert.equal(seated, 0, where);
      assert.ok(after > 80, where);
    });
  });
});

test("seal and wrench are brought by the hand and never pop up at the joint", () => {
  (
    [
      ["default", "data-replacement-seal"],
      ["changed", "data-tightening-tool"],
    ] as const
  ).forEach(([name, mark]) => {
    const input = LEAK_INPUTS[name];
    assert.deepEqual(getMarkedInk({ frame: 71.75, input, name: mark }), []);
    const first = getMarkedInk({ frame: 72, input, name: mark });
    assert.ok(first.length > 0 && first[0].opacity < 0.5, name);
    assert.ok(getUnion(first)!.right < JOINT.x - 60, name);
    getQuarterFrames({ from: 78, to: 101 }).forEach((frame) => {
      const box = getMarkedBox({ frame, input, name: mark })!;
      const { x, y } = _getHand({ frame, input });
      const where = `${name} f${frame}`;
      assert.ok(x >= box.left - 3 && x <= box.right + 3, where);
      assert.ok(y >= box.top - 3 && y <= box.bottom + 3, where);
    });
    const { opacity } = getMarkedInk({ frame: 78, input, name: mark }).at(-1)!;
    assert.ok(opacity >= 0.9, name);
  });
  const [seated, later] = [101, 165].map((frame) => {
    return getMarkedBox({ frame, name: "data-replacement-seal" })!;
  });
  assert.equal((seated.left + seated.right) / 2, JOINT.x);
  assert.deepEqual(later, seated);
});

/** The headlines of an input that can be read on a frame. */
function _getHeadlines(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input }>>,
) {
  const { input } = shot;
  const { labels, repair } = input;
  return Object.entries({
    containment: labels.containment,
    phase: labels.repair,
    repair: repair.label,
    test: labels.test,
    result: getResult(input),
  })
    .filter(([, text]) => {
      return getTextOpacity({ ...shot, text }) > 0;
    })
    .map(([name]) => {
      return name;
    });
}

test("there is one headline at a time, and it says what is being done", () => {
  (["stopped", "still-leaking", "not-tested"] as const).forEach((retest) => {
    [true, false].forEach((showPhaseCaptions) => {
      const input = { ...NAMED, retest, showPhaseCaptions };
      const isTestNamed = showPhaseCaptions && retest !== "not-tested";
      getQuarterFrames({ from: 12, to: 167 }).forEach((frame) => {
        const headlines = _getHeadlines({ frame, input });
        assert.ok(headlines.length <= 1, `${retest} f${frame} ${headlines}`);
      });
      const seen = [54, 61, 90, 107, 125, 139, 150, 165].map((frame) => {
        return _getHeadlines({ frame, input })[0];
      });
      const containment = showPhaseCaptions ? "containment" : undefined;
      const testing = isTestNamed ? "test" : "repair";
      assert.deepEqual(
        seen,
        [
          containment,
          containment,
          "repair",
          "repair",
          testing,
          testing,
          "result",
          "result",
        ],
        `${retest} ${showPhaseCaptions}`,
      );
    });
  });
});

test("the headlines are solid while their step lasts, in any theme", () => {
  timingThemes.concat(INK_THEMES).forEach((themeName) => {
    const { labels, repair } = NAMED;
    [
      { frames: [48, 54, 61], text: labels.containment },
      { frames: [86, 101, 107], text: repair.label },
      { frames: [124, 130, 139], text: labels.test },
      { frames: [150, 165], text: labels.stopped },
    ].forEach(({ frames, text }) => {
      frames.forEach((frame) => {
        assert.ok(
          getTextOpacity({ frame, input: NAMED, themeName, text }) >= 0.9,
          `${themeName} f${frame} ${text}`,
        );
      });
    });
  });
});

test("the result is seen from f146 on and never earlier", () => {
  LEAK_NAMES.filter((name) => {
    // Their words are all alike, so none of them can be told apart.
    return name !== "dense" && name !== "minimum";
  }).forEach((name) => {
    const input = LEAK_INPUTS[name];
    const { stopped, continued, untested } = input.labels;
    timingThemes.forEach((themeName) => {
      [12, 60, 107, 119, 145, 145.75].forEach((frame) => {
        [stopped, continued, untested].forEach((text) => {
          assert.equal(
            getTextOpacity({ frame, input, themeName, text }),
            0,
            `${name} ${themeName} f${frame}`,
          );
        });
      });
      const text = getResult(input);
      assert.ok(getTextOpacity({ frame: 146, input, themeName, text }) > 0);
      assert.ok(getTextOpacity({ frame: 150, input, themeName, text }) >= 0.9);
    });
  });
});

test("only the dry pipe and the example's name are there before f12", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      ["data-worker-part", "data-side-leak", "data-outlet-flow"].forEach(
        (mark) => {
          assert.deepEqual(getMarkedInk({ frame, input, name: mark }), []);
        },
      );
      ["walls", "joint"].forEach((value) => {
        const ink = getMarkedInk({ frame, input, name: "data-pipe", value });
        assert.ok(ink.length > 0, `${name} f${frame} ${value}`);
      });
      assert.equal(
        getTextOpacity({ frame, input, text: input.workerLabel }),
        0,
      );
    });
    [28, 61].forEach((frame) => {
      ["data-pipe", "data-worker-part"].forEach((mark) => {
        const ink = getMarkedInk({ frame, input, name: mark });
        const opacities = ink.map(prop("opacity"));
        assert.ok(Math.max(...opacities) >= 0.9, `${name} ${mark}`);
      });
    });
  });
});
