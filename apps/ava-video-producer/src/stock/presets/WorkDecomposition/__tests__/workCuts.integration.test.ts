import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CUT_ENDS,
  getCutProgressesFromMarkup,
  getPiecesFromMarkup,
  TIMING_THEMES,
  WORK_INPUTS,
  workStage,
} from "./workStage";
import type { Input } from "../WorkDecomposition.schema";

const { draw } = workStage;
const PARTITIONS: Input[] = [
  WORK_INPUTS.default,
  WORK_INPUTS.four,
  WORK_INPUTS.five,
  WORK_INPUTS.smallLast,
];

/** The frames each cut takes, from the end of the one before it. */
function _getCuts({ workItems }: Readonly<Input>): Array<{
  start: number;
  end: number;
}> {
  const ends = CUT_ENDS[workItems.length - 1];
  return ends.map((end, index) => {
    return { start: index === 0 ? 38 : ends[index - 1], end };
  });
}

test("a cut starts once its parent cut is complete and ends on its cue", () => {
  TIMING_THEMES.forEach((themeName) => {
    PARTITIONS.forEach((input) => {
      _getCuts(input).forEach(({ start, end }, index) => {
        const read = (frame: number) => {
          return getCutProgressesFromMarkup(draw({ frame, input, themeName }));
        };
        const where = `${themeName} cut ${index} of ${input.workItems.length}`;
        assert.equal(read(start)[index] ?? 0, 0, where);
        const drawn = getQuarterFrames({ from: start, to: end }).map(
          (frame) => {
            const progresses = read(frame);
            assert.ok(
              progresses.slice(0, index).every((progress) => {
                return progress === 1;
              }),
              `${where} f${frame}`,
            );
            return progresses[index] ?? 0;
          },
        );
        assert.ok(drawn[4] > 0, `${where} waits`);
        assert.ok(drawn.at(-2)! < 1 && drawn.at(-1) === 1, where);
        drawn.slice(1).forEach((progress, step) => {
          assert.ok(progress >= drawn[step], `${where} runs back`);
        });
      });
    });
  });
});

/** How strong the tint of the piece at an index is, from 0 to 1. */
function _getTintOpacity({
  markup,
  index,
}: Readonly<{ markup: string; index: number }>): number {
  const tints = [
    ...markup.matchAll(/<g opacity="([^"]*)"><rect data-piece-id/g),
  ];
  return Number(tints[index]?.[1] ?? 0);
}

test("a piece has no tint before its own cut, and the last two share one", () => {
  TIMING_THEMES.forEach((themeName) => {
    PARTITIONS.forEach((input) => {
      const ids = input.workItems.map(prop("id"));
      const cuts = _getCuts(input);
      const getTinted = (frame: number) => {
        const markup = draw({ frame, input, themeName });
        return getPiecesFromMarkup(markup).map(prop("id"));
      };
      cuts.forEach(({ end }, index) => {
        const where = `${themeName} f${end}`;
        const isLast = index === cuts.length - 1;
        assert.deepEqual(getTinted(end - 0.25), ids.slice(0, index), where);
        assert.deepEqual(
          getTinted(end),
          isLast ? ids : ids.slice(0, index + 1),
          where,
        );
        const markup = draw({ frame: end, input, themeName });
        assert.ok(_getTintOpacity({ markup, index }) > 0, where);
        const settled = draw({ frame: end + 7, input, themeName });
        assert.equal(_getTintOpacity({ markup: settled, index }), 1, where);
      });
    });
  });
});

test("every piece keeps its exact share of the slab, before and after the gutters", () => {
  Object.values(WORK_INPUTS).forEach((input) => {
    const total = input.workItems.reduce((sum, { effort }) => {
      return sum + effort;
    }, 0);
    [79.75, 84, 90, 111, 150].forEach((frame) => {
      const pieces = getPiecesFromMarkup(draw({ frame, input }));
      assert.equal(pieces.length, input.workItems.length);
      pieces.forEach(({ width, height }, index) => {
        const share = (135_000 * input.workItems[index].effort) / total;
        assert.ok(Math.abs(width * height - share) <= share / 1000);
      });
    });
    // Uncut, they are the very slab they come from.
    const whole = getPiecesFromMarkup(draw({ frame: 80, input }));
    const right = Math.max(
      ...whole.map(({ x, width }) => {
        return x + width;
      }),
    );
    const bottom = Math.max(
      ...whole.map(({ y, height }) => {
        return y + height;
      }),
    );
    assert.deepEqual([whole[0].x, whole[0].y], [90, 230]);
    assert.ok(Math.abs(right - 590) < 1e-6 && Math.abs(bottom - 500) < 1e-6);
  });
});

test("the gutters open after every cut and never close again", () => {
  TIMING_THEMES.forEach((themeName) => {
    const input = WORK_INPUTS.five;
    const gaps = getQuarterFrames({ from: 80, to: 112 }).map((frame) => {
      const [first, second] = getPiecesFromMarkup(
        draw({ frame, input, themeName }),
      );
      return second.x - first.x - first.width;
    });
    assert.ok(Math.abs(gaps[0]) < 1e-6 && gaps[4] > 0, themeName);
    assert.ok(Math.abs(gaps.at(-1)! - 8) < 1e-6, themeName);
    gaps.slice(1).forEach((gap, index) => {
      assert.ok(gap >= gaps[index] - 1e-9, `${themeName} +${index / 4}`);
    });
  });
});

test("names wait for the gutters and all stand by the hold", () => {
  TIMING_THEMES.forEach((themeName) => {
    PARTITIONS.forEach((input) => {
      const getNames = (frame: number) => {
        const markup = draw({ frame, input, themeName });
        return input.workItems.filter(({ label }) => {
          return markup.includes(`aria-label="${label}"`);
        }).length;
      };
      getQuarterFrames({ from: 78, to: 100 }).forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const [first, second] = getPiecesFromMarkup(markup);
        const isOpen =
          second.x - first.x - first.width >= 8 - 1e-6 ||
          second.y - first.y - first.height >= 8 - 1e-6;
        assert.ok(isOpen || getNames(frame) === 0, `${themeName} f${frame}`);
      });
      assert.equal(getNames(111), input.workItems.length, themeName);
      const held = draw({ frame: 111, input, themeName });
      [111.25, 130, 150, 167].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), held, themeName);
      });
    });
  });
});

test("any order of seeks in one mounted tree draws what a fresh one does", async (context) => {
  const { draw: seek, drawFresh } = mountInDom(context);
  const frames = [150, 55, 54, 20, 73, 72.5, 88, 100, 79, 40, 111, 38];
  for (const input of [WORK_INPUTS.default, WORK_INPUTS.smallLast]) {
    for (const frame of frames) {
      const element = workStage.makeElement({ frame, input });
      assert.equal(await seek(element), await drawFresh(element), `f${frame}`);
    }
  }
});
