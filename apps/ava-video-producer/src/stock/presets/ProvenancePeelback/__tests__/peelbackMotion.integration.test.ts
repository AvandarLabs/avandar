/** The sheets come out from under the claim, and only then show words. */
import assert from "node:assert/strict";
import test from "node:test";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getSelectedIndex,
  INPUTS,
  MOTION_THEMES,
  readFrame,
  readPlaces,
  type InputName,
} from "./peelbackStage";

const MOVING: readonly InputName[] = ["default", "fan of three"];

MOTION_THEMES.forEach((themeName) => {
  test(`no sheet shows words before it is clear of the claim under ${themeName}`, () => {
    MOVING.forEach((name) => {
      const shown = getQuarterFrames({ from: 38, to: 115 }).flatMap((frame) => {
        const read = readFrame({ name, frame, themeName });
        const { sourceTexts, claim, sheets } = read;
        sourceTexts.forEach(({ source, label }) => {
          assert.ok(
            !isOverlapping(sheets[source].box, claim),
            `${name} f${frame}: ${label} under the claim`,
          );
        });
        return sourceTexts;
      });
      assert.ok(shown.length > 0, `${name}: no words at all`);
    });
  });
});

MOTION_THEMES.forEach((themeName) => {
  test(`the sheets go straight to their places under ${themeName}`, () => {
    MOVING.forEach((name) => {
      const selected = getSelectedIndex(name);
      const read = (frame: number) => {
        return readPlaces({ name, frame, themeName }).sheets;
      };
      const settled = read(150);
      const start = read(30);
      getQuarterFrames({ from: 36, to: 92 }).reduce((last, frame) => {
        const sheets = read(frame);
        sheets.forEach((sheet, index) => {
          (["x", "y", "angle"] as const).forEach((side) => {
            const way = settled[index][side] - start[index][side];
            const step = sheet[side] - last[index][side];
            const rest = settled[index][side] - sheet[side];
            const place = `${name} f${frame}: sheet ${index} ${side}`;
            assert.ok(step * way >= -1e-9, `${place} turns back`);
            assert.ok(rest * way >= -1e-9, `${place} goes too far`);
          });
        });
        assert.equal(sheets[selected].angle, 0, `${name}: the passage tilts`);
        return sheets;
      }, start);
      const last = readPlaces({ name, frame: 150, themeName });
      assert.deepEqual([last.claim.left, last.claim.top], [64, 96]);
      assert.deepEqual([settled[selected].x, settled[selected].y], [496, 96]);
      settled.forEach(({ angle }, index) => {
        assert.equal(Math.abs(angle), index === selected ? 0 : 2);
      });
    });
  });
});

test("Classic moves the sheets from f39 and has them in place on f78", () => {
  MOVING.forEach((name) => {
    const read = (frame: number) => {
      return readPlaces({ name, frame }).sheets;
    };
    assert.deepEqual(read(38), read(36));
    assert.notDeepEqual(read(39), read(38));
    assert.notDeepEqual(read(77), read(78));
    assert.deepEqual(read(78), read(150));
  });
});

test("parallel sheets never tilt", () => {
  assert.equal(INPUTS.changed.sourceArrangement, "parallel-sheets");
  getQuarterFrames({ from: 30, to: 90 }).forEach((frame) => {
    readPlaces({ name: "changed", frame }).sheets.forEach(({ angle }) => {
      assert.equal(angle, 0);
    });
  });
});
