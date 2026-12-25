/** Behavioral conservation and physical choreography assertions. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReturningLearnerWorktable } from "./ReturningLearnerWorktable";
import {
  newActivitiesInput,
  changedInput,
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  denseInput,
} from "./ReturningLearnerWorktable.fixtures";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(ReturningLearnerWorktable, {
        frame,
        input,
        accent: "#81d7bd",
        id: "packet15",
      }),
    ),
  );
}
test("original portfolio identities and marks survive interruption and return", () => {
  [24, 72, 150].forEach((frame) => {
    const markup = _render({ frame: frame, input: changedInput });
    changedInput.priorWork.forEach((work) => {
      return assert.equal(
        markup.split(`data-work-id="${work.id}"`).length - 1,
        1,
      );
    });
    assert.equal(markup.split('data-learner="true"').length - 1, 1);
  });
  const hold = _render({ frame: 150, input: changedInput });
  assert.equal([...hold.matchAll(/data-review-target="drawing"/g)].length, 2);
  assert.equal([...hold.matchAll(/data-new-activity="true"/g)].length, 1);
});

import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgTextEnvelopes } from "../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { returningLearnerWorktableContract as contract } from "./ReturningLearnerWorktable.contract";
import { inputSchema, type Input } from "./ReturningLearnerWorktable.schema";

/**
 * Rendered markup with each marked sketch-aware shape read as one element.
 * `SketchedShape` draws its plain shape inside a group that carries the
 * shape's markers (`data-*`, `aria-label`, `transform`), so the group's
 * attributes move onto the shape these assertions read.
 */
function _joinMarkedShapes(markup: string): string {
  return markup.replace(
    /<g((?:\s+(?:data-[\w-]+|aria-label|transform)="[^"]*")+)><(path|line|circle|rect|ellipse)\b([^>]*)><\/\2><\/g>/g,
    "<$2$1$3></$2>",
  );
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    frame < 48
      ? input.periodLabels.before
      : frame < 91
        ? input.periodLabels.interruption
        : input.periodLabels.return,
    input.activityLabels.retained,
    input.people.learner,
    input.people.teacher,
    input.caption,
    ...input.priorWork.map(prop("label")),
    ...input.returnActivities.flatMap((activity, index) => {
      return frame >= [105, 121, 137][index]
        ? [activity.label, input.activityLabels[activity.kind]]
        : [];
    }),
  ];
}
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract,
  render: _render,
  excludedTextFields: ["id", "kind", "form", "priorWorkId"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
} satisfies PresetAssertions<Input>;
registerStockPresetAssertions(options);
registerStockTextLayoutAssertions(options);
function _position({
  markup,
  marker,
}: {
  markup: string;
  marker: string;
}): number[] {
  const match = markup.match(
    new RegExp(
      `${marker}="[^"]+" transform="translate\\(([-.\\d]+) ([-.\\d]+)\\)"`,
    ),
  );
  assert.ok(match, marker);
  return [Number(match[1]), Number(match[2])];
}
test("the learner carries intact original geometry to the side table and back", () => {
  [denseInput, { ...denseInput, showPortfolioTrail: false }].forEach(
    (input) => {
      const initial = _render({ frame: 24, input: input });
      const interruption = _render({ frame: 58, input: input });
      const hold = _render({ frame: 150, input: input });
      const marks = (markup: string) => {
        return [
          ...markup.matchAll(/data-work-marks="([^"]+)" d="([^"]+)"/g),
        ].map((match) => {
          return match.slice(1);
        });
      };
      assert.deepEqual(marks(initial), marks(interruption));
      assert.deepEqual(marks(initial), marks(hold));
      const original = _position({ markup: initial, marker: "data-work-id" });
      const away = _position({ markup: interruption, marker: "data-work-id" });
      assert.ok(away[0] - original[0] > 450);
      assert.deepEqual(
        _position({ markup: hold, marker: "data-work-id" }),
        original,
      );
      [
        27.999, 28, 28.001, 37.5, 47.999, 48, 48.001, 67.999, 68, 68.001, 80,
        90.999, 91, 91.001,
      ].forEach((frame) => {
        const markup = _render({ frame: frame, input: input });
        const work = _position({ markup, marker: "data-work-id" });
        const learner = _position({ markup, marker: "data-learner" });
        assert.ok(Math.abs(work[0] - 20 - (learner[0] + 35)) < 1e-9);
        assert.ok(Math.abs(work[1] - (learner[1] - 10)) < 1e-9);
        assert.ok(
          work[0] - 21 >= 0 &&
            work[0] + 121 <= 960 &&
            work[1] - 47 > 130 &&
            work[1] + 28 < 300,
        );
      });
    },
  );
});
test("each teacher placement has continuous hand contact and preserves independent new activities", () => {
  [denseInput, newActivitiesInput].forEach((input) => {
    input.returnActivities.forEach((activity, index) => {
      const contact = [105, 121, 137][index];
      [contact - 5, contact - 2.5, contact].forEach((frame) => {
        const markup = _render({ frame: frame, input: input });
        const hand = markup.match(/data-teacher-hand="true" d="([^"]+)"/);
        assert.ok(hand);
        const coordinates = hand[1].match(/-?\d+(?:\.\d+)?/g)!.map(Number);
        const object = markup.match(
          new RegExp(
            `data-activity-object="${activity.id}"[^>]*transform="translate\\(([-.\\d]+) ([-.\\d]+)\\)"`,
          ),
        );
        assert.ok(object);
        const edge = Number(object[1]) + 22;
        assert.ok(Math.abs(coordinates.at(-2)! - edge) < 0.001);
        assert.ok(Math.abs(coordinates.at(-1)! - Number(object[2])) < 0.001);
      });
    });
    const markup = _render({ frame: 150, input: input });
    input.returnActivities.filter(propEq("kind", "new")).forEach((activity) => {
      return assert.ok(
        markup.includes(
          `data-activity-object="${activity.id}" data-new-activity="true"`,
        ),
      );
    });
  });
  assert.equal(
    [
      ..._render({ frame: 150, input: newActivitiesInput }).matchAll(
        /data-new-activity="true"/g,
      ),
    ].length,
    3,
  );
  assert.doesNotMatch(
    _render({ frame: 150, input: newActivitiesInput }),
    /data-review-target=/,
  );
});
test("review references, new empty references and exact bounds remain strict", () => {
  [
    undefined,
    {},
    { ...DEFAULT_INPUT, people: { ...DEFAULT_INPUT.people, learner: "" } },
    {
      ...DEFAULT_INPUT,
      returnActivities: [{ ...DEFAULT_INPUT.returnActivities[1], extra: true }],
    },
    {
      ...DEFAULT_INPUT,
      returnActivities: [
        { ...DEFAULT_INPUT.returnActivities[0], label: "x".repeat(29) },
      ],
    },
  ].forEach((value) => {
    return assert.equal(inputSchema.safeParse(value).success, false);
  });
  assert.ok(
    contract.semanticRules.some((rule) => {
      return (
        rule.paths.includes("returnActivities.*.priorWorkId") &&
        rule.description.includes("Multiple reviews")
      );
    }),
  );
  assert.deepEqual(inputSchema.parse(newActivitiesInput), newActivitiesInput);
});
test("the optional portfolio trail clears the complete moving learner caption", () => {
  [28, 34, 41, 48, 58, 68, 75, 82, 91].forEach((frame) => {
    const markup = _render({ frame, input: denseInput });
    const trail = markup.match(
      /data-portfolio-trail="true"[^>]*><path d="([^"]+)"/,
    );
    assert.ok(trail);
    const points = [...trail[1].matchAll(/[ML]([-.\d]+) ([-.\d]+)/g)].map(
      ([, x, y]) => {
        return { x: Number(x), y: Number(y) };
      },
    );
    assert.ok(points.length > 1);
    const label = SvgTextEnvelopes.getTextElementEnvelopesFromFragment(
      markup,
    ).find((entry) => {
      return entry.ariaLabel === denseInput.people.learner;
    });
    assert.ok(label);
    points.forEach(({ x, y }) => {
      assert.ok(
        x < label.left || x > label.right || y < label.top || y > label.bottom,
        `f${frame} ${x}`,
      );
    });
  });
});
test("the learner caption stays clear of the numbered original portfolio", () => {
  const input = {
    ...denseInput,
    people: { ...denseInput.people, learner: "W".repeat(20) },
  };
  [24, 38, 58, 80, 150].forEach((frame) => {
    const markup = _render({ frame: frame, input: input });
    const label = SvgTextEnvelopes.getTextElementEnvelopesFromFragment(
      markup,
    ).find((entry) => {
      return entry.ariaLabel === input.people.learner;
    });
    assert.ok(label);
    const work = _position({ markup, marker: "data-work-id" });
    assert.ok(label.right <= work[0] - 25);
  });
});
