/** The gap opens, the card comes down into it and both new joints attach. */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getBox,
  getInk,
  getInsertedIndex,
  getTheme,
  MOTION_THEMES,
  readFrame,
  type InputName,
} from "./spliceStage";

const MODULE_WIDTH = 140;
const MODULE_HEIGHT = 110;
const BASELINE = 290;
const MOVING: readonly InputName[] = ["default", "changed"];

/** The first quarter frame the inserted card stands on the baseline. */
function _getContact({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): number {
  const contact = getQuarterFrames({ from: 64, to: 124 }).find((frame) => {
    const { modules } = readFrame({ name, frame, themeName });
    return modules[getInsertedIndex(name)].top === BASELINE;
  });
  assert.ok(contact !== undefined, `${themeName}: ${name} never lands`);
  return contact;
}

MOTION_THEMES.forEach((themeName) => {
  test(`both new joints attach on the frame the card lands under ${themeName}`, () => {
    MOVING.forEach((name) => {
      const at = getInsertedIndex(name);
      const contact = _getContact({ name, themeName });
      if (themeName === "classic") {
        assert.equal(contact, 86);
      }
      getQuarterFrames({ from: 23, to: contact + 12 }).forEach((frame) => {
        const { ink } = readFrame({ name, frame, themeName });
        [at - 1, at].forEach((index) => {
          const joint = getInk({
            ink,
            name: "data-final-join",
            value: String(index),
          });
          assert.equal(joint.length > 0, frame >= contact, `${name} f${frame}`);
        });
        assert.equal(
          getInk({ ink, name: "data-edited-join" }).length > 0,
          frame < contact,
          `${name} f${frame}: the old joint`,
        );
      });
      const { ink, modules } = readFrame({ name, frame: contact, themeName });
      [at - 1, at].forEach((index) => {
        const joint = getInk({
          ink,
          name: "data-final-join",
          value: String(index),
        });
        const { left, right } = getBox(joint);
        assert.ok(left <= modules[index].left + MODULE_WIDTH + 1.6);
        assert.ok(right >= modules[index + 1].left - 1.6);
      });
    });
  });
});

MOTION_THEMES.forEach((themeName) => {
  test(`the card comes down into an open gap and never turns back under ${themeName}`, () => {
    MOVING.forEach((name) => {
      const at = getInsertedIndex(name);
      const frames = getQuarterFrames({ from: 36, to: 116 }).map((frame) => {
        return { frame, ...readFrame({ name, frame, themeName }) };
      });
      const settled = frames[frames.length - 1].modules;
      frames.forEach(({ frame, modules, ink }, step) => {
        const isOpen = modules.every(({ left }, index) => {
          return Math.abs(left - settled[index].left) < 1e-6;
        });
        const isFalling = modules[at].top > frames[0].modules[at].top;
        assert.ok(!isFalling || isOpen, `${name} f${frame}: falls early`);
        const outline = getInk({ ink, name: "data-landing-outline" });
        const isWaiting = frame >= 39 && modules[at].top < BASELINE;
        assert.equal(outline.length > 0, isWaiting, `${name} f${frame}`);
        const last = frames[Math.max(0, step - 1)].modules;
        modules.forEach(({ left, top }, index) => {
          const isLater = index > at;
          assert.ok(
            isLater ? left >= last[index].left : left <= last[index].left,
            `${name} f${frame}: module ${index} turns back`,
          );
          assert.ok(top >= last[index].top, `${name} f${frame}: rises`);
        });
      });
    });
  });
});

MOTION_THEMES.forEach((themeName) => {
  test(`everything is settled before the loop fade under ${themeName}`, () => {
    const { graphic } = getTheme(themeName).semantic.motion.loopFade;
    (["default", "changed", "dense"] as const).forEach((name) => {
      const rest = 180 - graphic - 12;
      const settled = readFrame({ name, frame: rest, themeName }).markup;
      [rest + 0.25, 150, 180 - graphic, 179].forEach((frame) => {
        assert.equal(
          readFrame({ name, frame, themeName }).markup,
          settled,
          `${name} f${frame}`,
        );
      });
    });
  });
});

test("Classic opens the gap on f39 and starts the card on f65", () => {
  MOVING.forEach((name) => {
    const at = getInsertedIndex(name);
    const read = (frame: number) => {
      return readFrame({ name, frame }).modules;
    };
    assert.deepEqual(read(38), read(30));
    assert.notDeepEqual(read(39), read(38));
    assert.equal(read(64)[at].top, read(30)[at].top);
    assert.ok(read(65)[at].top > read(64)[at].top);
    const readOutline = (frame: number) => {
      const { ink } = readFrame({ name, frame });
      return getInk({ ink, name: "data-landing-outline" });
    };
    assert.deepEqual(readOutline(38.75), [], `${name}: early outline`);
    assert.ok(readOutline(39)[0].opacity >= 0.2, `${name}: no outline`);
    const place = getBox(readOutline(64));
    const landed = read(150)[at];
    assert.ok(Math.abs(place.left - landed.left) <= 1);
    assert.ok(Math.abs(place.bottom - BASELINE - MODULE_HEIGHT) <= 1);
  });
});
