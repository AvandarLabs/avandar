import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReturn,
  getMarkedInk,
  getPaintThemesForInput,
  RETURN_INPUT_NAMES,
  RETURN_INPUTS,
  returnStage,
} from "./returnStage";
import type { Input } from "../ReturningLearnerWorktable.schema";

const { getTheme, paintThemes } = returnStage;
const { default: usual, changed, crossed, dense } = RETURN_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Every mark of the group that travels, and every mark of the teacher. */
const GROUP = ["data-learner", "data-work-id"];
const TEACHER = ["data-teacher", "data-teacher-hand", "data-teacher-palm"];

test("everything painted is on the stage", () => {
  RETURN_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 38, 58, 150].forEach((frame) => {
        const input = RETURN_INPUTS[name];
        const markup = drawReturn({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the learner and the sheets pass clear of the teacher on every frame", () => {
  const themes = ["classic", ...paintThemes.slice(1)];
  themes.forEach((themeName, index) => {
    const frames = getQuarterFrames({ from: 28, to: 91 }).filter(
      (_frame, step) => {
        // Classic at every quarter frame, the other themes at fewer.
        return index === 0 || step % 24 === 0;
      },
    );
    frames.forEach((frame) => {
      const markup = drawReturn({ frame, input: crossed, themeName });
      const [group, teacher] = [GROUP, TEACHER].map((names) => {
        return names.flatMap((name) => {
          return getMarkedInk({ markup, name });
        });
      });
      const gap = getDistance(getUnion(group)!, getUnion(teacher)!);
      assert.ok(gap >= 8, `${themeName} f${frame} ${gap}`);
    });
  });
});

test("nobody and nothing covers a card or a sheet that lies there", () => {
  [crossed, changed].forEach((input) => {
    getQuarterFrames({ from: 91, to: 140 }).forEach((frame) => {
      const markup = drawReturn({ frame, input });
      const things = [
        ...input.priorWork.map(({ id }) => {
          return { name: "data-work-id", value: id };
        }),
        ...input.returnActivities.map(({ id }) => {
          return { name: "data-activity-object", value: id };
        }),
        { name: "data-teacher", value: "true" },
        { name: "data-learner", value: "true" },
      ].flatMap((mark) => {
        const box = getUnion(getMarkedInk({ markup, ...mark }));
        return box ? [{ box, name: `${mark.name} ${mark.value}` }] : [];
      });
      things.forEach((thing, index) => {
        things.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(thing.box, other.box) ||
              // The learner holds the first sheet.
              (thing.name === `data-work-id ${input.priorWork[0].id}` &&
                other.name === "data-learner true"),
            `f${frame} ${thing.name} ${other.name}`,
          );
        });
      });
    });
  });
});

test("both people have two arms, on the way and at work", () => {
  getQuarterFrames({ from: 0, to: 150 })
    .filter((_frame, step) => {
      return step % 6 === 0;
    })
    .forEach((frame) => {
      const people = getPeopleFromMarkup(drawReturn({ frame }));
      assert.equal(people.length, 2, `f${frame}`);
      people.forEach((person) => {
        const { clear, apart } = getArmCounts(person);
        assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, `f${frame}`);
      });
    });
});

test("the teacher's arm passes beside their own head", () => {
  getQuarterFrames({ from: 92, to: 137 }).forEach((frame) => {
    const markup = drawReturn({ frame, input: changed });
    const { place } = getPeopleFromMarkup(markup).find((person) => {
      return person.place.y > 300;
    })!;
    const arm = markup.match(/data-teacher-hand="true".*? d="([^"]+)"/s)!;
    const [x, y, handX, handY] = arm[1].match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    const head = { height: 14 * place.scaleY, radius: 7 * place.scaleY };
    const [alongX, alongY] = [handX - x, handY - y];
    const gap = (head.height * Math.abs(alongX)) / Math.hypot(alongX, alongY);
    // The lines of the head and the arm are 3 units together.
    assert.ok(alongY >= 0 || gap >= head.radius + 3, `f${frame} ${gap}`);
  });
});

/** The tasks of an input that go back to a sheet. */
function _getReviews(input: Input): Input["returnActivities"] {
  return input.returnActivities.filter(({ kind }) => {
    return kind === "review";
  });
}

test("a leader starts at its card and ends at its sheet", () => {
  [usual, changed, crossed, dense].forEach((input) => {
    const reviews = _getReviews(input);
    ["classic", "thickest-lines"].forEach((themeName) => {
      const markup = drawReturn({ frame: 150, input, themeName });
      const leaders = markup.match(/data-review-target=/g) ?? [];
      assert.equal(leaders.length, reviews.length);
      reviews.forEach(({ id, priorWorkId }) => {
        const [leader, card, sheet] = [
          { name: "data-from", value: id },
          { name: "data-activity-object", value: id },
          { name: "data-work-id", value: priorWorkId },
        ].map((mark) => {
          return getUnion(getMarkedInk({ markup, ...mark }))!;
        });
        const where = `${themeName} ${id}`;
        assert.ok(getDistance(leader, card) < 1, `${where} at the card`);
        assert.ok(getDistance(leader, sheet) < 1, `${where} at the sheet`);
        assert.match(
          markup,
          new RegExp(
            `data-review-target="${priorWorkId}"[^>]*data-from="${id}"`,
          ),
        );
      });
    });
  });
});

test("each leader has its own lane and its own end", () => {
  [usual, changed, crossed, dense].forEach((input) => {
    const markup = drawReturn({ frame: 150, input });
    const steps = _getReviews(input).map(({ id }) => {
      const path = markup.match(
        new RegExp(`data-from="${id}"[^>]*>.*?<path[^>]* d="([^"]*)"`, "s"),
      )!;
      const [lane, end] = path[1].match(/[HV] ?([\d.]+)/g)!;
      return { lane, end };
    });
    (["lane", "end"] as const).forEach((step) => {
      const values = steps.map((leader) => {
        return leader[step];
      });
      assert.equal(new Set(values).size, values.length, step);
    });
  });
});

test("without its trail the picture only loses the trail", () => {
  [usual, changed].forEach((source) => {
    [14, 40, 60, 105, 150].forEach((frame) => {
      const [shown, hidden] = [true, false].map((showPortfolioTrail) => {
        return drawReturn({ frame, input: { ...source, showPortfolioTrail } });
      });
      const trails = getMarkedInk({
        markup: shown,
        name: "data-portfolio-trail",
      });
      assert.ok(trails.length > 0, `f${frame}`);
      const read = (markup: string) => {
        return getPaintedInkFromMarkup(markup).filter(({ data }) => {
          return data["data-portfolio-trail"] === undefined;
        });
      };
      assert.deepEqual(read(shown), read(hidden), `f${frame}`);
      assert.doesNotMatch(hidden, /data-portfolio-trail/);
    });
  });
});

test("the words of a task stand under its own card", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawReturn({ frame: 150, input: crossed, themeName });
    const words = getWordsFromMarkup(markup);
    const cards = crossed.returnActivities.map(({ id }) => {
      const name = "data-activity-object";
      return getUnion(getMarkedInk({ markup, name, value: id }))!;
    });
    crossed.returnActivities.forEach(({ label: name }, index) => {
      const word = words.find(({ label }) => {
        return label === name;
      })!;
      const distances = cards.map((card) => {
        return getDistance(word, card);
      });
      assert.equal(
        distances.indexOf(Math.min(...distances)),
        index,
        `${themeName} ${name}`,
      );
      assert.ok(distances[index] < 30, `${themeName} ${name}`);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "crossed"] as const).forEach((name) => {
      [14, 58, 150].forEach((frame) => {
        const input = RETURN_INPUTS[name];
        const markup = drawReturn({ frame, themeName, input });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
