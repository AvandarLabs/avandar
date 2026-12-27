import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { UtteranceToModelDraft } from "../UtteranceToModelDraft";
import {
  DRAFT_INPUTS,
  DRAFT_NAMES,
  draftStage,
  getCard,
  getCardTexts,
  getCopy,
  getTexts,
  getTimedItems,
  type SeenText,
} from "./draftStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../UtteranceToModelDraft.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getTheme,
  paintThemes,
  timingThemes,
} = draftStage;
const STAGE = { left: 24, top: 16, right: 948, bottom: 594 };

type ItemShot = Shot<Input> & Readonly<{ id: string }>;

/** The words of the phrase that travels for an item. */
function _getCopyText(shot: Readonly<ItemShot>): SeenText {
  const copy = getCopy(shot)!;
  return getTexts(shot).find((text) => {
    return isInside(text, copy);
  })!;
}

/** Where a phrase is, by the place it is painted from. */
function _getCopyPoint({ id, ...shot }: Readonly<ItemShot>): {
  x: number;
  y: number;
} {
  const [, x, y] = drawShot(shot).match(
    new RegExp(`data-phrase-copy="${id}"[^>]*translate\\(([\\d.]+) ([\\d.]+)`),
  )!;
  return { x: Number(x), y: Number(y) };
}

test("each phrase sets out right under its own words", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    [
      ...["classic", "figtree-studio"],
      ...["widest-tracking-classic", "widest-tracking-inter-studio"],
      ...["widest-tracking-tall", "data-line-height-3.5"],
    ].forEach((themeName) => {
      getTimedItems(input).forEach(({ id, partId, cue }) => {
        const shot = { frame: cue, input, themeName };
        const source = getMarkedBox({
          ...{ ...shot, frame: 38 },
          name: "data-phrase-underline",
          value: partId,
        })!;
        const sentence = getMarkedBox({
          ...shot,
          name: "data-source-backing",
        })!;
        const copy = getCopy({ ...shot, id })!;
        const where = `${name} ${themeName} ${id}`;
        // The cue frame already shows a first trace of the way.
        const isCentered = id === input.draft.relationships[0].id;
        const aside = isCentered
          ? (copy.left + copy.right - source.left - source.right) / 2
          : copy.left - source.left;
        assert.ok(Math.abs(aside) <= 24, `${where} ${aside}`);
        assert.ok(copy.top >= sentence.bottom, where);
        assert.ok(copy.top <= sentence.bottom + 14, `${where} ${copy.top}`);
      });
    });
  });
});

test("a phrase comes down exactly where the label of its card takes over", () => {
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const input = DRAFT_INPUTS[name];
      getTimedItems(input).forEach(({ id, land }) => {
        const shot = { input, themeName, id };
        const copy = _getCopyText({ ...shot, frame: land - 0.01 });
        const [, label] = getCardTexts({ ...shot, frame: land });
        const where = `${name} ${themeName} ${id}`;
        const isCentered = id === input.draft.relationships[0].id;
        const getAnchor = ({ left, right }: Box) => {
          return isCentered ? (left + right) / 2 : left;
        };
        const aside = getAnchor(copy) - getAnchor(label);
        assert.ok(Math.abs(aside) <= 4, `${where} ${aside}`);
        // Both start at one baseline, in letters of slightly different size.
        const above = copy.top - label.top;
        assert.ok(above >= -2 && above <= 14, `${where} ${above}`);
        const card = getCard({ ...shot, frame: land })!;
        const chip = getCopy({ ...shot, frame: land - 0.01 })!;
        assert.ok(isInside(chip, card), where);
      });
    });
  });
});

test("a phrase never slows down only to jump at its card", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "secondOwner"] as const).forEach((name) => {
      const input = DRAFT_INPUTS[name];
      getTimedItems(input).forEach(({ id, land }) => {
        // In quarters, so that a turn of the way does not look like a stop.
        const steps = [land - 2, land - 1].map((from) => {
          const points = [0, 0.25, 0.5, 0.75, 0.999].map((part) => {
            return _getCopyPoint({ frame: from + part, input, themeName, id });
          });
          return points.slice(1).reduce((sum, { x, y }, index) => {
            return sum + Math.hypot(x - points[index].x, y - points[index].y);
          }, 0);
        });
        const [before, last] = steps;
        const where = `${name} ${themeName} ${id} ${before} ${last}`;
        assert.ok(last <= 1.5 * before + 0.5, where);
        // It is still on its way until its card takes over.
        assert.ok(last > 0.02, where);
      });
    });
  });
});

test("a phrase stays under the sentence and off every card and line that stands", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    ["classic", "slowest-everything", "widest-tracking-classic"].forEach(
      (themeName) => {
        const items = getTimedItems(input);
        items.forEach(({ id, cue, land }) => {
          getQuarterFrames({ from: cue, to: land - 0.25 }).forEach((frame) => {
            const shot = { frame, input, themeName };
            const where = `${name} ${themeName} ${id} f${frame}`;
            const copy = getCopy({ ...shot, id })!;
            const sentence = getMarkedBox({
              ...shot,
              name: "data-source-backing",
            })!;
            assert.ok(copy.top >= sentence.bottom, where);
            assert.ok(isInside(copy, STAGE), where);
            items.filter(propEq("id", id)).forEach((item) => {
              assert.equal(getCard({ ...shot, id: item.id }), undefined);
            });
            items.forEach((other) => {
              const card = getCard({ ...shot, id: other.id });
              const isFree = !card || !isOverlapping(copy, card);
              assert.ok(isFree, `${where} on ${other.id}`);
            });
            ["data-relation-arrow", "data-relation-hinge"].forEach((line) => {
              const ink = getMarkedBox({ ...shot, name: line });
              assert.ok(!ink || !isOverlapping(copy, ink), `${where} ${line}`);
            });
          });
        });
      },
    );
  });
});

test("the sentence and the draft's title hide what passes behind them in any theme", () => {
  paintThemes.forEach((themeName) => {
    const input = DRAFT_INPUTS.changedAcross;
    getTimedItems(input).forEach(({ cue, land }) => {
      const frames = getQuarterFrames({ from: cue, to: land - 1 });
      const [passing] = frames.slice(-24);
      const markup = drawShot({ frame: passing, input, themeName });
      const order = [
        "data-phrase-copy=",
        "data-draft-caption-backing=",
        "data-source-backing=",
      ].map((mark) => {
        return markup.indexOf(mark);
      });
      assert.ok(order[0] > 0, themeName);
      assert.ok(order[0] < order[1] && order[1] < order[2], themeName);
      ["data-draft-caption-backing", "data-source-backing"].forEach((mark) => {
        const [, fill] = markup.match(
          new RegExp(`<rect ${mark}="true"[^>]*fill="([^"]+)"`),
        )!;
        const isClear =
          /^#(?:[\da-f]{3}[\da-e]|[\da-f]{6}(?!ff)[\da-f]{2})$/iu.test(fill) ||
          /rgba|transparent|none/u.test(fill);
        assert.ok(!isClear, `${themeName} ${mark} ${fill}`);
      });
    });
  });
});

test("a ground that lets things through still covers what passes behind words", () => {
  const markup = renderToStaticMarkup(
    createElement(UtteranceToModelDraft, {
      ...{ frame: 46, input: DRAFT_INPUTS.default, id: "clear-ground" },
      ...{ accent: "#65d6ad", background: "#24303a80" },
    }),
  );
  assert.match(markup, /data-phrase-copy=/u);
  ["data-draft-caption-backing", "data-source-backing"].forEach((mark) => {
    const [, fill] = markup.match(
      new RegExp(`<rect ${mark}="true"[^>]*fill="([^"]+)"`),
    )!;
    assert.equal(fill, "#24303a", mark);
  });
});

test("nothing shows through a phrase, and its words can be read in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      const input = DRAFT_INPUTS[name];
      getTimedItems(input).forEach(({ id, cue, land }) => {
        [cue + 2, land - 1].forEach((frame) => {
          const shot = { frame, input, themeName };
          const where = `${name} ${themeName} ${id} f${frame}`;
          const text = _getCopyText({ ...shot, id });
          const slip = getMarkedInk({
            ...shot,
            name: "data-phrase-copy",
            value: id,
          }).find((ink) => {
            return isInside(text, ink);
          })!;
          assert.ok(slip.opacity >= 0.9, where);
          assert.match(slip.color, /^#[\da-f]{6}$/iu, where);
          const faint = listFaintWords({ markup: drawShot(shot), ground });
          assert.deepEqual(faint, [], where);
        });
      });
    });
  });
});

test("a phrase is solid by its third frame and stays so until it is down", () => {
  const input = DRAFT_INPUTS.default;
  timingThemes.forEach((themeName) => {
    getTimedItems(input).forEach(({ id, partId, cue, land }) => {
      const part = input.sentenceParts.find(propEq("id", partId))!;
      getQuarterFrames({ from: cue + 2, to: land - 0.25 }).forEach((frame) => {
        const text = _getCopyText({ frame, input, themeName, id });
        assert.ok(text.opacity >= 0.9, `${themeName} ${id} f${frame}`);
        assert.equal(text.label.trim(), part.text.trim());
      });
    });
  });
});

test("a phrase goes no further around the title than its words reach", () => {
  const input = DRAFT_INPUTS.default;
  const [{ id, cue, land }] = getTimedItems(input);
  const longTitle = {
    ...input,
    copy: { ...input.copy, draft: "Proposed model of the shared workshop" },
  };
  const [short, long] = [input, longTitle].map((drawn) => {
    const title = getTexts({ frame: 38, input: drawn }).find(
      propEq("label", drawn.copy.draft),
    )!;
    const passing = getQuarterFrames({ from: cue, to: land - 0.25 })
      .map((frame) => {
        return getCopy({ frame, input: drawn, id })!;
      })
      .filter(({ top, bottom }) => {
        return top < title.bottom && bottom > title.top;
      });
    assert.ok(passing.length > 0);
    return { title, passing };
  });
  [short, long].forEach(({ title, passing }) => {
    passing.forEach(({ left }) => {
      assert.ok(left > title.right && left < title.right + 24);
    });
  });
  assert.ok(long.title.right > short.title.right + 60);
});
