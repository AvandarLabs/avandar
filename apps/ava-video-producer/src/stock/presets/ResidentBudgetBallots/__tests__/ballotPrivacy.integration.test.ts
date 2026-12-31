/** Once the box is open, nothing tells whose ballot is whose. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  drawBallots,
  getBallotFrame,
  getSampledFrames,
  INPUT_NAMES,
  INPUTS,
} from "./ballotStage";
import type { Input } from "../ResidentBudgetBallots.schema";

/** The first frame on which no resident may be linked to a paper. */
const ANONYMOUS_FROM = 76;

/** The same ballots in other hands. */
function _getShuffledInputs(input: Readonly<Input>): Input[] {
  const { ballots } = input;
  return [
    { ...input, ballots: [...ballots].reverse() },
    { ...input, ballots: [...ballots.slice(1), ballots[0]] },
  ];
}

INPUT_NAMES.forEach((name) => {
  test(`handing the ballots to other residents leaves the count as it is: ${name}`, () => {
    const input = INPUTS[name];
    const frames = getSampledFrames({ from: ANONYMOUS_FROM, to: 146 }).filter(
      (frame) => {
        return Number.isInteger(frame * 2);
      },
    );
    const drawn = frames.map((frame) => {
      return drawBallots({ frame, input });
    });
    _getShuffledInputs(input).forEach((shuffled) => {
      frames.forEach((frame, index) => {
        assert.equal(
          drawBallots({ frame, input: shuffled }),
          drawn[index],
          `f${frame}`,
        );
      });
    });
  });
});

test("cast papers look and move alike whatever is on them", () => {
  const input = INPUTS.mixed;
  const cast = input.ballots.filter(({ projectId }) => {
    return projectId !== null;
  });
  const swapped = {
    ...input,
    ballots: input.ballots.map((ballot) => {
      const index = cast.indexOf(ballot);
      return index < 0 ? ballot : cast[(index + 1) % cast.length];
    }),
  };
  getSampledFrames({ from: 0, to: 70 }).forEach((frame) => {
    assert.equal(
      drawBallots({ frame, input: swapped }),
      drawBallots({ frame, input }),
      `f${frame}`,
    );
  });
});

test("an abstaining resident looks like any other until their paper leaves", () => {
  const input = INPUTS.default;
  const everyoneCasts = {
    ...input,
    ballots: input.ballots.map((ballot) => {
      return { ...ballot, projectId: "bench" };
    }),
  };
  const oneAbstains = {
    ...everyoneCasts,
    ballots: everyoneCasts.ballots.map((ballot, index) => {
      return index === 1 ? { ...ballot, projectId: null } : ballot;
    }),
  };
  const getRow = ({
    drawn,
    frame,
  }: Readonly<{ drawn: Input; frame: number }>) => {
    return getBallotFrame({ frame, input: drawn })
      .shapes.filter(({ markers }) => {
        return "data-resident" in markers;
      })
      .map(prop("attributes"));
  };
  assert.ok(getRow({ drawn: everyoneCasts, frame: 20 }).length > 0);
  getSampledFrames({ from: 0, to: 39 }).forEach((frame) => {
    assert.deepEqual(
      getRow({ drawn: oneAbstains, frame }).map(({ stroke, fill }) => {
        return [stroke, fill];
      }),
      getRow({ drawn: everyoneCasts, frame }).map(({ stroke, fill }) => {
        return [stroke, fill];
      }),
      `f${frame}`,
    );
  });
});

test("no attribute ties a resident to a ballot or to a choice", () => {
  const { default: input } = INPUTS;
  getSampledFrames({ from: 0, to: 167 }).forEach((frame) => {
    const markup = drawBallots({ frame, input });
    assert.doesNotMatch(markup, /ballots\.\d/, `f${frame}`);
    [...markup.matchAll(/<[^>]*data-resident[^>]*>/g)].forEach(([tag]) => {
      assert.doesNotMatch(tag, /b[1-4]|bench|books|abstain|cast/, tag);
    });
    if (frame < 59) {
      assert.doesNotMatch(markup, /data-(?:ballot|paper|choice)="/);
    }
  });
});
