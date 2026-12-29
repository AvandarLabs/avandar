/** The caption, the accent and the untouched joints, each on its cue. */
import assert from "node:assert/strict";
import test from "node:test";
import { getOverlap } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  ACCENT,
  getBox,
  getInk,
  getInsertedIndex,
  getNames,
  INPUTS,
  readFrame,
  themeNames,
  type InputName,
} from "./spliceStage";

const MODULE_WIDTH = 140;
const MODULE_HEIGHT = 110;

/** The visible words of the edit caption. */
function _getCaption(
  options: Readonly<Parameters<typeof readFrame>[0]>,
): ReturnType<typeof readFrame>["texts"] {
  return readFrame(options).texts.filter(({ label, y }) => {
    // The title and the preview may say the same, above and under the caption.
    return label === INPUTS[options.name].editLabel && y > 150 && y < 290;
  });
}

test("the new card and its caption come in on f23, over the original chain", () => {
  (["default", "changed", "minimum"] as const).forEach((name) => {
    const inserted = String(getInsertedIndex(name));
    const before = readFrame({ name, frame: 22.75 });
    const card = { name: "data-step-index", value: inserted };
    assert.deepEqual(getInk({ ink: before.ink, ...card }), [], name);
    assert.deepEqual(_getCaption({ name, frame: 22.75 }), [], name);
    const { ink } = readFrame({ name, frame: 23 });
    const painted = getInk({ ink, ...card });
    assert.ok(painted[0].opacity >= 0.2, name);
    assert.equal(_getCaption({ name, frame: 23 }).length, 1, name);
  });
});

test("only the joint that will open is accented at f38", () => {
  getNames("classic").forEach((name) => {
    const at = getInsertedIndex(name);
    const { ink } = readFrame({ name, frame: 38 });
    const accented = ink.filter(({ color, data }) => {
      return color === ACCENT && data["data-step-index"] !== String(at);
    });
    assert.ok(accented.length > 0, `${name}: no accent`);
    accented.forEach(({ data }) => {
      assert.equal(data["data-edited-join"], INPUTS[name].steps[at + 1].id);
    });
    const early = readFrame({ name, frame: 22.75 }).ink;
    assert.ok(
      early.every(({ color }) => {
        return color !== ACCENT;
      }),
      `${name}: early accent`,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`untouched joints stay on both of their cards under ${themeName}`, () => {
    (["changed", "widest 4 left"] as const).forEach((name) => {
      const at = getInsertedIndex(name);
      [36, 38, 39, 45.25, 52, 60, 72.75, 85.75, 86, 98, 150].forEach(
        (frame) => {
          const { ink, modules } = readFrame({ name, frame, themeName });
          INPUTS[name].steps.slice(1).forEach((_, index) => {
            if (index === at || index + 1 === at) {
              return;
            }
            const joint = getInk({
              ink,
              name: "data-final-join",
              value: String(index),
            });
            const place = `${name} joint ${index} f${frame}`;
            assert.ok(joint.length > 0, `${place}: missing`);
            const { left, right } = getBox(joint);
            assert.ok(
              left <= modules[index].left + MODULE_WIDTH + 1.6,
              `${place}: off its left card`,
            );
            assert.ok(
              right >= modules[index + 1].left - 1.6,
              `${place}: off its right card`,
            );
            assert.ok(joint[0].opacity > 0.99, `${place}: faded`);
            assert.ok(
              joint.every(({ color }) => {
                return color !== ACCENT;
              }),
              `${place}: accented`,
            );
          });
        },
      );
    });
  });
});

test("the edit caption leaves with the contact and is gone from f94", () => {
  getNames("classic").forEach((name) => {
    assert.equal(_getCaption({ name, frame: 86 }).length, 1, name);
    [94, 97, 98, 120, 150, 167].forEach((frame) => {
      assert.deepEqual(_getCaption({ name, frame }), [], `${name} f${frame}`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the edit caption stands clear beside the raised card under ${themeName}`, () => {
    getNames(themeName)
      .filter((name) => {
        return INPUTS[name].editLabel.length > 1;
      })
      .forEach((name) => {
        const at = getInsertedIndex(name);
        [23, 38, 64, 80].forEach((frame) => {
          const { ink } = readFrame({ name, frame, themeName });
          const [caption] = _getCaption({ name, frame, themeName });
          const place = `${name} f${frame}`;
          assert.ok(caption, place);
          assert.ok(caption.left >= 0 && caption.right <= 960, place);
          const blocks = ink.filter(({ data }) => {
            return "data-step-index" in data || "data-landing-outline" in data;
          });
          blocks.forEach((block) => {
            assert.equal(getOverlap(caption, block), undefined, place);
          });
        });
        const { modules } = readFrame({ name, frame: 38, themeName });
        const [caption] = _getCaption({ name, frame: 38, themeName });
        const isRight = caption.left > modules[at].left;
        const room = modules[at].left + MODULE_WIDTH / 2;
        assert.equal(isRight, room <= 480, `${name}: the narrower side`);
        assert.ok(caption.top < modules[at].top + MODULE_HEIGHT);
      });
  });
});
