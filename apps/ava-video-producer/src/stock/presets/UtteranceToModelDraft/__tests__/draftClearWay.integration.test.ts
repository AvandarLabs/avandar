import assert from "node:assert/strict";
import test from "node:test";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  DRAFT_INPUTS,
  draftStage,
  getTimedItems,
} from "./draftStage";
import {
  getCopyGroup,
  listHindrances,
  listTravelHindrances,
} from "./listHindrances";

(["default", "changed", "minimum", "dense"] as const).forEach((name) => {
  test(`every phrase is seen whole all the way: ${name}`, () => {
    const input = DRAFT_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const hindrances = listTravelHindrances({ input, themeName });
      assert.deepEqual(hindrances, [], themeName);
    });
  });
});

test("a clip, a mask, a cover, a word and the edge of the stage are each found", () => {
  const input = DRAFT_INPUTS.default;
  const [{ id }] = getTimedItems(input);
  const markup = draftStage.drawShot({ frame: 42, input });
  assert.deepEqual(listHindrances({ markup, id }), []);
  const { start, end } = getCopyGroup({ markup, id });
  const [before, group, after] = [
    markup.slice(0, start),
    markup.slice(start, end),
    markup.slice(end),
  ];
  const { left, top, bottom } = getUnion(getPaintedInkFromMarkup(group))!;
  const cover = `<rect x="${left}" y="${top}" width="4" height="4" fill="#000"/>`;
  const word = `<text x="${left}" y="${bottom + 8}" font-size="12" font-family="Arial">word</text>`;
  const broken = {
    clip: `${before}<g clip-path="url(#a)">${group}</g>${after}`,
    mask: before + group.replace("<g", '<g mask="url(#a)"') + after,
    cover: before + group + cover + after,
    word: before + word + group + after,
    edge:
      before.replace("<svg>", '<svg><g transform="translate(-200 0)">') +
      `${group}${after.replace("</svg>", "</g></svg>")}`,
  };
  Object.entries(broken).forEach(([name, drawing]) => {
    const hindrances = listHindrances({ markup: drawing, id });
    assert.equal(hindrances.length, 1, `${name} ${hindrances.join(", ")}`);
  });
});
