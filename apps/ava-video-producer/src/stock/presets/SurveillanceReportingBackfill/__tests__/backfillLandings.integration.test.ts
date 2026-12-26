import assert from "node:assert/strict";
import test from "node:test";
import {
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { BACKFILL_INPUT_NAMES, BACKFILL_INPUTS } from "./backfillInputs";
import {
  backfillStage,
  getBarTotal,
  getChipCorners,
  getChips,
  getInkOf,
  getLateIds,
  readWords,
} from "./backfillStage";
import type { Input } from "../SurveillanceReportingBackfill.schema";

const { draw, timingThemes } = backfillStage;

/** Every curve and length that changes how a report moves on its way. */
const TRAVEL_THEMES = timingThemes.filter((themeName) => {
  return /classic|travel|tempo|stagger|slowest/.test(themeName);
});

/** Those of them that change when a report sets out or lands. */
const PACE_THEMES = TRAVEL_THEMES.filter((themeName) => {
  return !themeName.endsWith("-travel");
});

type Corner = Readonly<{ left: number; top: number }>;

type Way = Readonly<{ from: Corner; to: Corner }>;

function _getWay({ from, to }: Way): number {
  return Math.hypot(to.left - from.left, to.top - from.top);
}

function _isSamePlace(way: Way): boolean {
  return _getWay(way) < 1e-6;
}

function _isMoving(step: number): boolean {
  return step > 1e-6;
}

/** Where the late chips rest: in the tray, and on their column. */
function _getRests({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): Corner[][] {
  return [0, 150].map((frame) => {
    return getChipCorners({ markup: draw({ frame, input, themeName }), input });
  });
}

test("a report lands on the very frame its column grows, and not earlier", () => {
  TRAVEL_THEMES.forEach((themeName) => {
    (["default", "oneColumn", "tallNeighbor"] as const).forEach((name) => {
      const input = BACKFILL_INPUTS[name];
      const [, ends] = _getRests({ input, themeName });
      const totals = [getBarTotal(draw({ frame: 60, input, themeName }))];
      getQuarterFrames({ from: 60, to: 110 }).forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const chips = getChipCorners({ markup, input });
        const total = getBarTotal(markup);
        if (total !== totals[totals.length - 1]) {
          assert.ok(Number.isInteger(frame), `${themeName} ${name} f${frame}`);
          totals.push(total);
        }
        const numThere = chips.filter((chip, index) => {
          return _isSamePlace({ from: chip, to: ends[index] });
        }).length;
        assert.equal(numThere, total, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("a report never turns back, and its last step is no jump", () => {
  TRAVEL_THEMES.forEach((themeName) => {
    (["default", "lateToOneDay", "oneColumn", "tallNeighbor"] as const).forEach(
      (name) => {
        const input = BACKFILL_INPUTS[name];
        const [starts, ends] = _getRests({ input, themeName });
        const shots = Array.from({ length: 50 }, (_, index) => {
          const frame = 60 + index;
          return getChipCorners({
            markup: draw({ frame, input, themeName }),
            input,
          });
        });
        input.records.forEach(({ id }, index) => {
          const places = shots.map((shot) => {
            return shot[index];
          });
          const steps = places.slice(1).map((to, step) => {
            return _getWay({ from: places[step], to });
          });
          const moving = steps.filter(_isMoving);
          const where = `${themeName} ${name} ${id} ${moving
            .map((step) => {
              return step.toFixed(1);
            })
            .join(" ")}`;
          if (!getLateIds(input).includes(id)) {
            assert.equal(moving.length, 0, where);
            return;
          }
          const isFlown = !_isSamePlace({
            from: starts[index],
            to: ends[index],
          });
          assert.ok(isFlown && moving.length >= 2, where);
          const largest = Math.max(...moving.slice(0, -1));
          assert.ok(moving[moving.length - 1] <= 1.5 * largest + 1, where);
          // Once it moves, it moves on every frame until it lies in its place.
          const first = steps.findIndex(_isMoving);
          const last = first + moving.length;
          assert.ok(steps.slice(first, last).every(_isMoving), where);
        });
      },
    );
  });
});

test("up to three reports fly all the way from the tray when it is clear", () => {
  (["default", "lateToOneDay", "tallNeighbor", "minimum"] as const).forEach(
    (name) => {
      const input = BACKFILL_INPUTS[name];
      const [starts] = _getRests({ input, themeName: "classic" });
      getLateIds(input).forEach((id, order) => {
        const index = input.records.findIndex((record) => {
          return record.id === id;
        });
        const pickUp = 62 + 13 * order;
        const [still, first] = [pickUp, pickUp + 1].map((frame) => {
          return getChipCorners({ markup: draw({ frame, input }), input })[
            index
          ];
        });
        assert.ok(
          _isSamePlace({ from: still, to: starts[index] }),
          `${name} ${id}`,
        );
        const away = _getWay({ from: starts[index], to: first });
        assert.ok(
          !_isSamePlace({ from: first, to: starts[index] }) && away < 26,
          `${name} ${id}`,
        );
      });
    },
  );
});

test("a report that cannot fly there appears beside the top of its column", () => {
  (["oneColumn", "dense", "takingTurns"] as const).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    const [starts, ends] = _getRests({ input, themeName: "classic" });
    getLateIds(input).forEach((id, order) => {
      const index = input.records.findIndex((record) => {
        return record.id === id;
      });
      const pickUp = 62 + 4 * order;
      const before = getChipCorners({
        markup: draw({ frame: pickUp - 0.25, input }),
        input,
      })[index];
      assert.ok(
        _isSamePlace({ from: before, to: starts[index] }),
        `${name} ${id}`,
      );
      getQuarterFrames({ from: pickUp, to: pickUp + 4 }).forEach((frame) => {
        const chip = getChipCorners({ markup: draw({ frame, input }), input })[
          index
        ];
        const end = ends[index];
        assert.ok(Math.abs(chip.top - end.top) < 1e-6, `${name} f${frame}`);
        const away = chip.left - end.left;
        assert.ok(away >= 0 && away <= 46, `${name} f${frame} ${away}`);
        assert.equal(frame === pickUp + 4, away === 0, `${name} f${frame}`);
      });
    });
  });
});

test("only one report is in the air while four or more arrive", () => {
  (["oneColumn", "dense", "takingTurns"] as const).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    PACE_THEMES.forEach((themeName) => {
      const [starts, ends] = _getRests({ input, themeName });
      getQuarterFrames({ from: 61, to: 109 }).forEach((frame) => {
        const chips = getChipCorners({
          markup: draw({ frame, input, themeName }),
          input,
        });
        const numMoving = chips.filter((chip, index) => {
          return (
            !_isSamePlace({ from: chip, to: starts[index] }) &&
            !_isSamePlace({ from: chip, to: ends[index] })
          );
        }).length;
        assert.ok(numMoving <= 1, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("the key on a report is the number of its own row, also in the air", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    [0, 64, 70, 84, 99, 150].forEach((frame) => {
      const markup = draw({ frame, input });
      const rows = input.records.map(({ id }) => {
        const box = getUnion(
          getInkOf({ markup, attribute: "data-record-row", value: id }),
        );
        assert.ok(box, `${name} no row for "${id}"`);
        return readWords(markup).flatMap((word) => {
          return isInside(word, box) ? [word.label] : [];
        });
      });
      getChips({ markup, input }).forEach(({ id, numbers }, index) => {
        const key = [String(index + 1)];
        assert.deepEqual(numbers, key, `${name} f${frame} chip "${id}"`);
        assert.deepEqual(rows[index], key, `${name} f${frame} row "${id}"`);
      });
    });
  });
});
