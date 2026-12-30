import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  FEEDBACK_INPUTS,
  feedbackStage,
  getCaptionOpacityFromMarkup,
  getCardFromMarkup,
  getCuesFromInput,
  getNoteFromMarkup,
  TIMING_THEMES,
} from "./feedbackStage";
import type { Input } from "../FeedbackRefinement.schema";

const { draw } = feedbackStage;
const { default: single, changed, twoRounds } = FEEDBACK_INPUTS;
const withoutTrail = FEEDBACK_INPUTS.twoRoundsWithoutTrail;
const EXCHANGES: Input[] = [single, changed, twoRounds, withoutTrail];

/** Runs a check for some exchanges under every way to time them. */
function _forEachExchange({
  check,
  exchanges = EXCHANGES,
}: Readonly<{
  check: (options: Readonly<{ input: Input; themeName: string }>) => void;
  exchanges?: readonly Input[];
}>): void {
  TIMING_THEMES.forEach((themeName) => {
    exchanges.forEach((input) => {
      check({ input, themeName });
    });
  });
}

test("the copy changes as a whole on the frame the card is back", () => {
  _forEachExchange({
    check: ({ input, themeName }) => {
      getCuesFromInput(input).trips.forEach(({ start, commit }, index) => {
        const { draft, revised } = input.rounds[index];
        const read = (frame: number) => {
          const markup = draw({ frame, input, themeName });
          const copies = [draft, revised].filter((copy) => {
            return markup.includes(`aria-label="${copy}"`);
          });
          return { card: getCardFromMarkup(markup), copies };
        };
        [start, commit - 24, commit - 1, commit - 0.25].forEach((frame) => {
          const where = `${themeName} f${frame}`;
          assert.equal(read(frame).card.text, draft, where);
          assert.deepEqual(read(frame).copies, [draft], where);
        });
        assert.deepEqual(read(commit), {
          card: { x: 100, text: revised },
          copies: [revised],
        });
      });
    },
  });
});

test("the card touches each station on its cue and never backs up", () => {
  _forEachExchange({
    exchanges: [single, twoRounds],
    check: ({ input, themeName }) => {
      const { trips, done, finalX } = getCuesFromInput(input);
      const legs = [
        ...trips.flatMap(({ start, review, commit }) => {
          return [
            { from: start, to: review, goal: 560 },
            { from: review, to: commit, goal: 100 },
          ];
        }),
        ...(input.rounds.length === 1
          ? [{ from: trips[0].commit, to: done, goal: finalX }]
          : []),
      ];
      const getX = (frame: number) => {
        return getCardFromMarkup(draw({ frame, input, themeName })).x;
      };
      legs.forEach(({ from, to, goal }) => {
        const where = `${themeName} f${from}`;
        const steps = getQuarterFrames({ from, to }).map((frame) => {
          return Math.abs(goal - getX(frame));
        });
        assert.equal(steps[0], 460, where);
        assert.equal(steps.at(-1), 0, where);
        assert.ok(steps[4] < 460, `${where} stands still`);
        assert.ok(steps.at(-2)! > 0, `${where} arrives early`);
        steps.slice(1).forEach((left, index) => {
          assert.ok(left <= steps[index], `${where} +${index / 4}`);
        });
      });
      assert.equal(getX(done + 30), finalX);
    },
  });
});

test("a note is not there before the review, stands on it, and stays on the card until it is back", () => {
  _forEachExchange({
    exchanges: [single, twoRounds],
    check: ({ input, themeName }) => {
      getCuesFromInput(input).trips.forEach(
        ({ start, review, commit }, round) => {
          const read = (frame: number) => {
            const markup = draw({ frame, input, themeName });
            return {
              note: getNoteFromMarkup({ markup, round }),
              hasTether: markup.includes(`data-feedback-tether="${round}"`),
              x: getCardFromMarkup(markup).x,
            };
          };
          const where = `${themeName} round ${round}`;
          getQuarterFrames({ from: start, to: review - 0.25 }).forEach(
            (frame) => {
              const { note, hasTether } = read(frame);
              assert.equal(note, undefined, `${where} f${frame}`);
              assert.ok(!hasTether, `${where} f${frame}`);
            },
          );
          getQuarterFrames({ from: review, to: commit - 0.25 }).forEach(
            (frame) => {
              const { note, hasTether, x } = read(frame);
              assert.deepEqual(note, { x: x - 10, y: 350, opacity: 1 }, where);
              assert.ok(hasTether, `${where} f${frame}`);
            },
          );
          assert.equal(read(commit).hasTether, false, where);
        },
      );
    },
  });
});

test("a note rests in its own slot, or is gone within twelve frames", () => {
  _forEachExchange({
    check: ({ input, themeName }) => {
      getCuesFromInput(input).trips.forEach(({ commit }, round) => {
        const getNote = (frame: number) => {
          return getNoteFromMarkup({
            markup: draw({ frame, input, themeName }),
            round,
          });
        };
        const where = `${themeName} round ${round}`;
        if (!input.showReviewTrail) {
          assert.equal(getNote(commit + 12), undefined, where);
          return;
        }
        const slot = { x: 80 + 410 * round, y: 500, opacity: 1 };
        [commit + 26, 167].forEach((frame) => {
          assert.deepEqual(getNote(frame), slot, `${where} f${frame}`);
        });
        const depths = getQuarterFrames({ from: commit, to: commit + 26 }).map(
          (frame) => {
            return getNote(frame)!.y;
          },
        );
        depths.slice(1).forEach((y, index) => {
          assert.ok(y >= depths[index] && y <= 500, `${where} +${index / 4}`);
        });
      });
    },
  });
});

test("the caption answers the last contact and is readable in twelve frames", () => {
  _forEachExchange({
    check: ({ input, themeName }) => {
      const { done } = getCuesFromInput(input);
      const getOpacity = (frame: number) => {
        return getCaptionOpacityFromMarkup(draw({ frame, input, themeName }));
      };
      getQuarterFrames({ from: done - 4, to: done - 0.25 }).forEach((frame) => {
        assert.equal(getOpacity(frame), 0, `${themeName} f${frame}`);
      });
      // Two rounds end where the note still hangs, so the caption waits for it.
      if (input.rounds.length === 1) {
        assert.ok(getOpacity(done) > 0, themeName);
      }
      assert.equal(getOpacity(done + 12), 1, themeName);
    },
  });
});

test("the picture is complete and still until the clip fades", () => {
  _forEachExchange({
    check: ({ input, themeName }) => {
      const settled = input.rounds.length === 1 ? 144 : 156;
      const final = draw({ frame: settled, input, themeName });
      [settled + 0.25, 160, 167].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), final, themeName);
      });
    },
  });
});

test("any order of seeks in one mounted tree draws what a fresh one does", async (context) => {
  const { draw: seek, drawFresh } = mountInDom(context);
  const frames = [150, 94, 93, 62, 20, 88, 87, 144, 143.5, 108, 104, 40, 167];
  for (const input of [single, twoRounds, withoutTrail]) {
    for (const frame of frames) {
      const element = feedbackStage.makeElement({ frame, input });
      assert.equal(await seek(element), await drawFresh(element), `f${frame}`);
    }
  }
});
