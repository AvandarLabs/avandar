/** Every total starts at zero and grows only as papers land. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  drawBallots,
  getBallotFrame,
  getQuarterFrames,
  getSampledFrames,
  INPUT_NAMES,
  INPUTS,
  type InputName,
} from "./ballotStage";

/** Every third frame up to the first landing, and quarter frames near it. */
const ZERO_FRAMES = getSampledFrames({ from: 0, to: 112 }).filter((frame) => {
  return frame % 3 === 0 || frame > 107;
});

/** The settled count of every lane, projects first and abstentions last. */
function _getFinalCounts(name: InputName): number[] {
  const { projects, ballots } = INPUTS[name];
  return [
    ...projects.map(({ id }) => {
      return id;
    }),
    null,
  ].map((projectId) => {
    return ballots.filter((ballot) => {
      return ballot.projectId === projectId;
    }).length;
  });
}

INPUT_NAMES.forEach((name) => {
  test(`every total stays at zero until a paper is in its lane: ${name}`, () => {
    ZERO_FRAMES.forEach((frame) => {
      const { counts } = getBallotFrame({ frame, input: INPUTS[name] });
      assert.ok(
        counts.every((count) => {
          return count === 0;
        }),
        `f${frame}: ${counts.join(" ")}`,
      );
    });
  });

  test(`each count is the papers lying unfolded in its lane: ${name}`, () => {
    const input = INPUTS[name];
    const final = getBallotFrame({ frame: 150, input }).tallyPapers;
    const steps = getQuarterFrames({ from: 108, to: 146 }).map((frame) => {
      const { counts, tallyPapers } = getBallotFrame({ frame, input });
      const numSettled = tallyPapers.filter(({ key, sheet }) => {
        const place = final.find((paper) => {
          return paper.key === key;
        });
        assert.ok(place, `f${frame}: ${key} is lost`);
        return JSON.stringify(place.sheet) === JSON.stringify(sheet);
      }).length;
      const total = counts.reduce((sum, count) => {
        return sum + count;
      }, 0);
      assert.equal(total, numSettled, `f${frame}`);
      return total;
    });
    steps.slice(1).forEach((total, index) => {
      assert.ok(total - steps[index] >= 0 && total - steps[index] <= 1);
    });
    assert.deepEqual(
      getBallotFrame({ frame: 145, input }).counts,
      _getFinalCounts(name),
    );
  });
});

test("the default counts two, one and one, with each choice drawn once", () => {
  getQuarterFrames({ from: 146, to: 165 }).forEach((frame) => {
    const { counts, tallyPapers, paperTexts } = getBallotFrame({
      frame,
      input: INPUTS.default,
    });
    assert.deepEqual(counts, [2, 1, 1]);
    assert.deepEqual(
      tallyPapers.map(({ key }) => {
        return key;
      }),
      ["b1", "b3", "b2", "b4"],
    );
    assert.deepEqual(
      paperTexts.map(({ label }) => {
        return label;
      }),
      ["b1", "b3", "b2", "b4"],
    );
  });
});

test("project names keep their order beside a separate abstention heading", () => {
  [0, 35, 150].forEach((frame) => {
    const { headings } = getBallotFrame({ frame, input: INPUTS.default });
    const lanes = headings.filter(({ markers, label }) => {
      return (
        ("data-tally" in markers || "data-abstentions" in markers) &&
        !/^\d+$/.test(label)
      );
    });
    assert.deepEqual(
      lanes.map(({ label }) => {
        return label;
      }),
      ["Demo seating project", "Demo reading project", "Abstained"],
    );
    lanes.slice(1).forEach((lane, index) => {
      assert.ok(lane.left > lanes[index].right);
    });
    const tally = headings.find(({ label }) => {
      return label === "Preferences counted";
    });
    assert.ok(tally);
    assert.equal(tally.left, lanes[0].left, "the count is headed on its left");
    assert.ok(tally.bottom < lanes[0].top);
  });
});

test("hiding the totals changes nothing but the totals", () => {
  const input = INPUTS["first-stacks"];
  getSampledFrames({ from: 0, to: 167 })
    .filter((frame) => {
      return Number.isInteger(frame);
    })
    .forEach((frame) => {
      const shown = getBallotFrame({ frame, input });
      const hidden = getBallotFrame({
        frame,
        input: { ...input, showTotals: false },
      });
      assert.deepEqual(hidden.counts, shown.counts);
      assert.deepEqual(
        hidden.tallyPapers.map(({ sheet }) => {
          return sheet;
        }),
        shown.tallyPapers.map(({ sheet }) => {
          return sheet;
        }),
      );
      assert.deepEqual(
        hidden.headings.map(({ label }) => {
          return label;
        }),
        shown.headings
          .map(({ label }) => {
            return label;
          })
          .filter((label) => {
            return !/^\d+$/.test(label);
          }),
      );
    });
});

test("the finished picture holds still until the loop fade", () => {
  INPUT_NAMES.forEach((name) => {
    const finished = drawBallots({ frame: 145, input: INPUTS[name] });
    [145.25, 150, 160.5, 167].forEach((frame) => {
      assert.equal(
        drawBallots({ frame, input: INPUTS[name] }),
        finished,
        `${name} f${frame}`,
      );
    });
  });
});
