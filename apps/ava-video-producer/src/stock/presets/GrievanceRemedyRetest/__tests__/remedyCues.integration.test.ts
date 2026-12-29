import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  REMEDY_INPUTS,
  REMEDY_NAMES,
  remedyStage,
  TESTED_NAMES,
} from "./remedyStage";
import type { Input } from "../GrievanceRemedyRetest.schema";
import type { Shot } from "./makeMarkedStage";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getMarkedPoint,
  getTheme,
  timingThemes,
} = remedyStage;

function _getWords(shot: Readonly<Shot<Input>>): string[] {
  return getWordsFromMarkup(drawShot(shot)).map(({ label }) => {
    return label;
  });
}

/** Where the handle or the switch is that the resident tries. */
function _getControl(shot: Readonly<Shot<Input>>): { x: number; y: number } {
  return getMarkedPoint({
    ...shot,
    name: "data-control",
    x: "data-control-x",
    y: "data-control-y",
  })!;
}

/** The end of an arm that somebody holds out. */
function _getHand(
  shot: Readonly<Shot<Input> & Readonly<{ name: string }>>,
): { x: number; y: number } | undefined {
  return getMarkedPoint({ ...shot, x: "data-hand-x", y: "data-hand-y" });
}

/** What the object looks like: its door, its handle or its light. */
function _getObjectLook(shot: Readonly<Shot<Input>>): string {
  const marks = ["data-locker-door", "data-light", "data-control"];
  return JSON.stringify(
    marks.map((name) => {
      return getMarkedInk({ ...shot, name }).map(
        ({ left, top, right, bottom, opacity }) => {
          return [left, top, right, bottom, opacity];
        },
      );
    }),
  );
}

/** How far the hand is from the control that it works. */
function _getMiss(shot: Readonly<Shot<Input>>): number {
  const hand = _getHand({ ...shot, name: "data-operation" });
  const control = _getControl(shot);
  return hand
    ? Math.hypot(hand.x - control.x, hand.y - control.y)
    : Number.POSITIVE_INFINITY;
}

test("both tries press the real handle or switch, with a short arm", () => {
  TESTED_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [19, 20, 21, 98, 101, 104].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        const shot = { frame, input, themeName };
        const resident = getMarkedBox({
          ...shot,
          name: "data-person",
          value: "resident",
        })!;
        const hand = _getHand({ ...shot, name: "data-operation" })!;
        assert.ok(_getMiss(shot) <= 2, where);
        assert.ok(hand.x - resident.right < 100, `${where} arm`);
      });
    });
  });
});

test("nothing works on the first try, and the object falls back to its fault", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const start = _getObjectLook({ frame: 12, input, themeName });
      const pressed = _getObjectLook({ frame: 20, input, themeName });
      const where = `${name} ${themeName}`;
      assert.notEqual(pressed, start, `${where} gives way`);
      [32, 50, 79, 97].forEach((frame) => {
        assert.equal(
          _getObjectLook({ frame, input, themeName }),
          start,
          `${where} f${frame}`,
        );
      });
    });
  });
});

test("only the worker touches the object from f33 to f79", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    getQuarterFrames({ from: 33, to: 79 }).forEach((frame) => {
      const where = `${name} f${frame}`;
      const shot = { frame, input };
      const object = getMarkedBox({ ...shot, name: "data-remedy-object" })!;
      const resident = [
        ...getMarkedInk({ ...shot, name: "data-person", value: "resident" }),
        ...getMarkedInk({ ...shot, name: "data-operation" }),
        ...getMarkedInk({ ...shot, name: "data-complaint-hand" }),
      ];
      resident.forEach((ink) => {
        assert.ok(getDistance(ink, object) >= 2, where);
      });
    });
    const touches = getQuarterFrames({ from: 33, to: 79 }).filter((frame) => {
      const hand = _getHand({ frame, input, name: "data-repair-hand" });
      const object = getMarkedBox({
        frame,
        input,
        name: "data-remedy-object",
      })!;
      return hand !== undefined && hand.x < object.right;
    });
    assert.ok(touches.length >= 20, name);
  });
});

test("the new part replaces the old one, and nothing of the old one stays", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const getPart = (options: { frame: number; name: string }) => {
        return getMarkedBox({ ...options, input, themeName });
      };
      const where = `${name} ${themeName}`;
      const old = getPart({ frame: 30, name: "data-old-part" })!;
      assert.ok(old, where);
      [30, 44].forEach((frame) => {
        const part = getPart({ frame, name: "data-replacement-part" });
        assert.equal(part, undefined, `${where} f${frame}`);
      });
      [79, 110, 150].forEach((frame) => {
        assert.equal(getPart({ frame, name: "data-old-part" }), undefined);
        const placed = getPart({ frame, name: "data-replacement-part" })!;
        assert.ok(placed, `${where} f${frame}`);
        const [middle, before] = [placed, old].map(_getMiddle);
        assert.ok(
          Math.hypot(middle.x - before.x, middle.y - before.y) < 4,
          `${where} f${frame} place`,
        );
        assert.equal(
          _getHand({ frame, input, themeName, name: "data-repair-hand" }),
          undefined,
          `${where} f${frame} hand`,
        );
      });
    });
  });
});

function _getMiddle({ left, top, right, bottom }: Box) {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

test("a part that moves is in the worker's hand", () => {
  (["default", "changed"] as const).forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      ["data-old-part", "data-replacement-part"].forEach((part) => {
        const frames = getQuarterFrames({ from: 36, to: 79 });
        const boxes = frames.map((frame) => {
          return getMarkedBox({ frame, input, themeName, name: part });
        });
        boxes.slice(1).forEach((box, index) => {
          const before = boxes[index];
          if (!box || !before || Math.abs(box.left - before.left) < 0.05) {
            return;
          }
          const frame = frames[index + 1];
          const shot = { frame, input, themeName };
          const hand = _getHand({ ...shot, name: "data-repair-hand" })!;
          const middle = _getMiddle(box);
          assert.ok(
            Math.hypot(hand.x - middle.x, hand.y - middle.y) < 8,
            `${name} ${themeName} ${part} f${frame}`,
          );
        });
      });
    });
  });
});

test("the result comes with the second try and not before the hand is there", () => {
  TESTED_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    const isWorking = input.testResults.after === "functioning";
    timingThemes.forEach((themeName) => {
      const where = `${name} ${themeName}`;
      const getLook = (frame: number) => {
        return _getObjectLook({ frame, input, themeName });
      };
      assert.equal(getLook(98), getLook(80), `${where} still`);
      assert.notEqual(getLook(102), getLook(80), `${where} gives way`);
      assert.equal(getLook(108) !== getLook(80), isWorking, `${where} result`);
      assert.equal(getLook(150), getLook(108), `${where} stays`);
      const light = getMarkedInk({
        frame: 108,
        input,
        themeName,
        name: "data-light",
      });
      if (input.object.kind === "desk-lamp") {
        assert.equal(
          light.some(({ opacity }) => {
            return opacity > 0;
          }),
          isWorking,
          `${where} light`,
        );
      }
    });
  });
});

test("an object that nobody tried has no second try and no words for one", () => {
  const input = REMEDY_INPUTS.notTested;
  const before = _getObjectLook({ frame: 80, input });
  getQuarterFrames({ from: 80, to: 170 }).forEach((frame) => {
    const markup = drawShot({ frame, input });
    assert.doesNotMatch(markup, /data-operation=/, `f${frame}`);
    assert.ok(!markup.includes(input.labels.test), `f${frame}`);
    assert.equal(_getObjectLook({ frame, input }), before, `f${frame}`);
  });
});

test("the complaint is put at the resident's side and stays there", () => {
  (["default", "workingLamp"] as const).forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const getMarker = (frame: number) => {
        return getMarkedBox({
          frame,
          input,
          themeName,
          name: "data-complaint-marker",
        });
      };
      const where = `${name} ${themeName}`;
      assert.equal(getMarker(20), undefined, where);
      const placed = getMarker(32)!;
      const person = getMarkedBox({
        frame: 32,
        input,
        themeName,
        name: "data-person",
        value: "resident",
      })!;
      assert.ok(placed.right < person.left, `${where} side`);
      assert.ok(person.left - placed.right < 60, `${where} near`);
      [44, 79, 119, 150].forEach((frame) => {
        assert.deepEqual(getMarker(frame), placed, `${where} f${frame}`);
      });
    });
  });
});

test("the hand holds the complaint by its edge, so its sign stays clear", () => {
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 24.25, to: 38 }).forEach((frame) => {
      const shot = { frame, themeName };
      const hand = _getHand({ ...shot, name: "data-complaint-hand" });
      const marker = getMarkedBox({ ...shot, name: "data-complaint-marker" });
      if (hand && marker) {
        const middle = _getMiddle(marker);
        const distance = Math.hypot(hand.x - middle.x, hand.y - middle.y);
        assert.ok(distance >= 10, `${themeName} f${frame} ${distance}`);
      }
    });
  });
});

test("a solved complaint steps back, and an open one does not", () => {
  const { highlight } = getTheme("classic").semantic.color;
  const getColors = (input: Input): string[] => {
    return getMarkedInk({
      frame: 150,
      input,
      name: "data-complaint-marker",
    }).map(({ color }) => {
      return color;
    });
  };
  assert.ok(!getColors(REMEDY_INPUTS.default).includes(highlight));
  assert.ok(getColors(REMEDY_INPUTS.workingPending).includes(highlight));
});

test("the words of each step stand beside whoever acts", () => {
  const { labels } = REMEDY_INPUTS.default;
  const getWord = (text: string) => {
    return getWordsFromMarkup(drawShot({ frame: 125 })).find(({ label }) => {
      return label === text;
    })!;
  };
  const [resident, worker] = ["resident", "worker"].map((value) => {
    return getMarkedBox({ frame: 125, name: "data-person", value })!;
  });
  [labels.issue, labels.test, labels.accepted].forEach((text) => {
    const word = getWord(text);
    assert.ok(resident.left - word.right > 0, text);
    assert.ok(resident.left - word.right < 70, text);
  });
  const repair = getWord(labels.repair);
  assert.ok(repair.left - worker.right > 0);
  assert.ok(repair.left - worker.right < 70);
});

test("the answer is there at f120, whole, and not a quarter frame before", () => {
  timingThemes.forEach((themeName) => {
    const { accepted, pending } = REMEDY_INPUTS.default.labels;
    const before = { frame: 119.75, themeName };
    assert.ok(_getWords(before).includes(pending), themeName);
    assert.ok(!_getWords(before).includes(accepted), themeName);
    assert.ok(_getWords({ frame: 120, themeName }).includes(accepted));
    const getAnswer = (frame: number) => {
      return getMarkedInk({ frame, themeName, name: "data-response-marker" });
    };
    assert.deepEqual(getAnswer(120), getAnswer(150), themeName);
    assert.notDeepEqual(getAnswer(119.75), getAnswer(120), themeName);
    getAnswer(120).forEach(({ opacity }) => {
      assert.ok(opacity >= 0.9, themeName);
    });
  });
});

test("accepted, open and pending have three shapes", () => {
  const shapes = (["default", "changed", "workingPending"] as const).map(
    (name) => {
      const markup = drawShot({ frame: 150, input: REMEDY_INPUTS[name] });
      return markup
        .split('data-response-marker="separate"')[1]
        .split("</g>")[0]
        .replaceAll(/#[\da-f]{3,8}/gi, "");
    },
  );
  assert.equal(new Set(shapes).size, 3);
});

test("only an answer is given with a hand", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    const isAnswered = input.participantResponse !== "pending";
    assert.equal(
      _getHand({ frame: 130, input, name: "data-answer-hand" }) !== undefined,
      isAnswered,
      name,
    );
    assert.equal(
      _getHand({ frame: 119, input, name: "data-answer-hand" }),
      undefined,
      name,
    );
  });
});

test("everything has settled by f150", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawShot({ frame: 150, input, themeName });
      [155, 160, 167].forEach((frame) => {
        assert.equal(
          drawShot({ frame, input, themeName }),
          settled,
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});
