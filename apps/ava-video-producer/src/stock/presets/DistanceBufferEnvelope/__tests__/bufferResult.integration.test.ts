import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BUFFER_INPUT_NAMES,
  BUFFER_INPUTS,
  bufferStage,
  FEW_THEMES,
  getCopies,
  getCount,
  getInsideIndices,
  type Copy,
} from "./bufferStage";
import { _getVisibleRowKeys } from "./DistanceBufferEnvelopeTestHelpers";
import type { Input } from "../DistanceBufferEnvelope.schema";

const { draw, timingThemes } = bufferStage;

/** The inputs whose copies differ in number, way or place. */
const RESULT_INPUTS = [
  "default",
  "changed",
  "dense",
  "noneInside",
  "sixSpread",
  "sixTogether",
] as const;
type ResultInput = (typeof RESULT_INPUTS)[number];
type Shot = { frame: number; copies: Copy[] };

const SHOTS = new Map<string, Shot[]>();

/** The copies on every quarter frame, drawn once for all tests. */
function _getShots({
  name,
  themeName,
}: Readonly<{ name: ResultInput; themeName: string }>): Shot[] {
  const key = `${name} ${themeName}`;
  const shots =
    SHOTS.get(key) ??
    getQuarterFrames({ from: 110, to: 142 }).map((frame) => {
      const markup = draw({ input: BUFFER_INPUTS[name], frame, themeName });
      return { frame, copies: getCopies(markup) };
    });
  SHOTS.set(key, shots);
  return shots;
}

test("only points in the circle get a copy, and one leaves after the other", () => {
  timingThemes.forEach((themeName) => {
    RESULT_INPUTS.forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      const ids = getInsideIndices(input).map((index) => {
        return input.locations[index].id;
      });
      const where = `${themeName} ${name}`;
      assert.equal(
        getCopies(draw({ input, frame: 109.75, themeName })).length,
        0,
        where,
      );
      const shots = _getShots({ name, themeName });
      const starts = ids.map((id) => {
        return shots.find(({ copies }) => {
          return copies.some((copy) => {
            return copy.id === id;
          });
        })?.frame;
      });
      starts.forEach((start, index) => {
        assert.ok(start !== undefined, `${where} ${ids[index]}`);
        assert.ok(index > 0 || start === 110, `${where} starts f${start}`);
        assert.ok(index === 0 || start > starts[index - 1]!, where);
      });
      const settled = getCopies(draw({ input, frame: 142, themeName }));
      assert.deepEqual(
        settled.map(({ id, x, y }) => {
          return { id, x, y };
        }),
        ids.map((id, index) => {
          return { id, x: 700, y: 278 + 48 * index };
        }),
        where,
      );
    });
  });
});

test("the count comes with the last landing and is readable at once", () => {
  timingThemes.forEach((themeName) => {
    RESULT_INPUTS.forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      const numInside = getInsideIndices(input).length;
      const where = `${themeName} ${name}`;
      const last =
        numInside === 0
          ? 143
          : _getShots({ name, themeName }).find(({ copies }) => {
              return (
                copies.length === numInside &&
                copies.every(({ x, y }, index) => {
                  return x === 700 && y === 278 + 48 * index;
                })
              );
            })?.frame;
      assert.ok(last !== undefined, `${where} lands by f142`);
      const before = draw({ input, frame: last - 0.25, themeName });
      assert.equal(getCount(before), undefined, `${where} f${last - 0.25}`);
      const label = `${numInside}/${input.locations.length}`;
      [last, 150, 165].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        assert.deepEqual(
          getCount(markup),
          { label, opacity: 1 },
          `${where} f${frame}`,
        );
        assert.deepEqual(
          _getVisibleRowKeys({ markup, lane: "included" }),
          getInsideIndices(input).map((index) => {
            return String(index + 1);
          }),
          `${where} f${frame}`,
        );
      });
    });
  });
});

test("the result waits in empty places until it is counted", () => {
  FEW_THEMES.forEach((themeName) => {
    BUFFER_INPUT_NAMES.forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      const getSlots = (frame: number) => {
        const markup = draw({ input, frame, themeName });
        return markup.split("data-waiting-slot").length - 1;
      };
      const where = `${themeName} ${name}`;
      [12, 38, 89, 109].forEach((frame) => {
        assert.equal(getSlots(frame), input.locations.length, where);
      });
      [143, 165].forEach((frame) => {
        assert.equal(getSlots(frame), 0, where);
      });
    });
  });
});
