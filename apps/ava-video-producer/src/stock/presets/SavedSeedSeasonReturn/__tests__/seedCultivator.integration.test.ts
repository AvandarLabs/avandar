import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getMarkedInk } from "./seedReadings";
import { drawSeed, getMoveThemes, type Shot } from "./seedStage";
import { getArmPoints, getSeedInputs, getWalls } from "./seedWays";

/** Where the shoulders of the person who carries are, in stage units. */
function _getShoulder(shot: Readonly<Shot>): number {
  return getPeopleFromMarkup(drawSeed(shot))[0].place.x;
}

/** The largest steps of a path, and how its last ones compare. */
function _assertNoLeap({
  path,
  most,
  where,
}: Readonly<{ path: readonly number[]; most: number; where: string }>): void {
  path.slice(1).forEach((value, index) => {
    const step = Math.abs(value - path[index]);
    assert.ok(step <= most, `${where} steps ${step.toFixed(1)} units`);
  });
}

test("the cultivator walks and reaches without leaps", () => {
  getSeedInputs().forEach(({ name, input }) => {
    const people = Array.from({ length: 180 }, (_, frame) => {
      return _getShoulder({ frame, input });
    });
    _assertNoLeap({ path: people, most: 70, where: `${name} walk` });
    const hands = Array.from({ length: 180 }, (_, frame) => {
      const markup = drawSeed({ frame, input });
      const { place, ownArms, addedArms } = getPeopleFromMarkup(markup)[0];
      const [hand] = [...addedArms, ...ownArms]
        .map((arm) => {
          return arm[arm.length - 1];
        })
        .sort((one, other) => {
          return other.x - one.x;
        });
      return {
        x: place.x + hand.x * place.scaleX,
        y: place.y + hand.y * place.scaleY,
      };
    });
    (["x", "y"] as const).forEach((axis) => {
      _assertNoLeap({
        path: hands.map((hand) => {
          return hand[axis];
        }),
        most: 75,
        where: `${name} hand ${axis}`,
      });
    });
  });
});

test("arms and bodies clear the jar, the lid, the tray and every word", () => {
  getSeedInputs().forEach(({ name, input }) => {
    getMoveThemes({
      name,
      themes: ["classic", "reversing-travel", "overshooting-travel"],
    }).forEach((themeName) => {
      getQuarterFrames({ from: 0, to: 150 }).forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        const obstacles = [...getWalls(markup), ...getWordsFromMarkup(markup)];
        const arm = getArmPoints(markup);
        const body = getMarkedInk({ markup, name: "data-cultivator" }).filter(
          ({ data }) => {
            return data["data-seed-hand"] === undefined;
          },
        );
        obstacles.forEach((obstacle) => {
          [...arm, ...body].forEach((part) => {
            assert.ok(!isOverlapping(part, obstacle), where);
          });
        });
      });
    });
  });
});

test("everybody has two arms on every quarter frame", () => {
  getSeedInputs().forEach(({ name, input }) => {
    getQuarterFrames({ from: 0, to: 150 }).forEach((frame) => {
      const people = getPeopleFromMarkup(drawSeed({ frame, input }));
      const isCooperative = input.cultivator.mode === "cooperative";
      assert.equal(people.length, isCooperative ? 2 : 1);
      people.forEach((person) => {
        const { clear, apart } = getArmCounts(person);
        assert.deepEqual([clear, apart], [2, 2], `${name} f${frame}`);
      });
    });
  });
});
