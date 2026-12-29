import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  EVIDENCE_INPUT_NAMES,
  EVIDENCE_INPUTS,
  evidenceStage,
  getPaintedValues,
} from "./evidenceStage";
import type { Input } from "../LateTypeEvidence.schema";

const { draw, getTheme, timingThemes } = evidenceStage;

/** The part of a frame that carries a mark, as one box. */
function _getBox({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): Box | undefined {
  return getUnion(
    getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return data[mark] !== undefined;
    }),
  );
}

/** The text and opacity of the decision, or undefined without one. */
function _getDecision({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>) {
  const label =
    input.policy === "widen-to-text" ? input.labels.text : input.labels.review;
  return listWordOpacities(markup).find(propEq("label", label));
}

test("only the numbers stand under the guess until f49", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const where = `${themeName} ${name}`;
      assert.equal(
        getPaintedValues(draw({ input, frame: 11.75, themeName })).length,
        0,
        where,
      );
      const markup = draw({ input, frame: 48, themeName });
      const values = getPaintedValues(markup);
      assert.deepEqual(
        values.map(({ value }) => {
          return value;
        }),
        input.values.slice(0, -1),
        where,
      );
      values.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${opacity}`);
      });
      const before = draw({ input, frame: 48.75, themeName });
      ["data-late-cell", "data-review-bracket"].forEach((mark) => {
        assert.doesNotMatch(before, new RegExp(mark), `${where} ${mark}`);
      });
    });
  });
});

test("the word comes with its amber frame on f49 and reads by f57", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const word = input.values.at(-1)!;
      const where = `${themeName} ${name}`;
      const getWord = (frame: number) => {
        return getPaintedValues(draw({ input, frame, themeName })).find(
          ({ value }) => {
            return value === word;
          },
        );
      };
      const { highlight } = getTheme(themeName).semantic.color;
      const start = draw({ input, frame: 49, themeName });
      assert.ok(getWord(49)!.opacity > 0, `${where} word`);
      const frames = getPaintedInkFromMarkup(start).filter(({ data }) => {
        return data["data-late-cell"] !== undefined;
      });
      assert.ok(
        frames.some(({ color, opacity }) => {
          return color === highlight && opacity > 0;
        }),
        `${where} frame`,
      );
      [57, 65, 81, 100].forEach((frame) => {
        assert.ok(getWord(frame)!.opacity >= 0.99, `${where} f${frame}`);
      });
    });
  });
});

test("the word has its contrast of 4.5 to 1 on f57 in every built-in theme", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      const { color, text } = getTheme(themeName).semantic;
      const input = EVIDENCE_INPUTS.default;
      const word = getPaintedValues(draw({ input, frame: 57, themeName })).at(
        -1,
      )!;
      assert.equal(word.value, "Pending");
      const contrast = getPaintedContrast({
        fill: text.graphic.data.color,
        opacity: word.opacity,
        ground: color.ground,
      });
      assert.ok(contrast >= 4.5, `${themeName} ${contrast}`);
    },
  );
});

test("the word does not fade with its frame", () => {
  const markup = draw({ input: EVIDENCE_INPUTS.default, frame: 51 });
  const frame = markup.match(/<g[^>]*data-late-frame[^>]*>.*?<\/g>/)?.[0];
  assert.ok(frame, "The amber frame has a group of its own");
  assert.doesNotMatch(frame, /Pending/);
});

test("the bracket starts after the word is read and spans the column by f81", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const where = `${themeName} ${name}`;
      const getBracket = (frame: number) => {
        const markup = draw({ input, frame, themeName });
        return _getBox({ markup, mark: "data-review-bracket" });
      };
      assert.equal(getBracket(57), undefined, where);
      const heights = getQuarterFrames({ from: 58, to: 81 }).map((frame) => {
        const box = getBracket(frame);
        return box ? box.bottom - box.top : 0;
      });
      heights.slice(1).forEach((height, index) => {
        assert.ok(height >= heights[index] - 3, `${where} shrinks`);
      });
      const bottom = 225 + 50 * input.values.length - 8;
      [81, 100, 112, 128, 165].forEach((frame) => {
        const box = getBracket(frame)!;
        assert.ok(box.top <= 226 && box.bottom >= bottom - 1, where);
      });
    });
  });
});

test("the decision stands in its place before anything leaves", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const where = `${themeName} ${name}`;
      const getAt = (frame: number) => {
        return _getDecision({
          markup: draw({ input, frame, themeName }),
          input,
        });
      };
      if (name !== "dense" && name !== "denseHold") {
        assert.equal(getAt(81.75), undefined, `${where} is early`);
        assert.ok(getAt(82)!.opacity > 0, `${where} f82`);
        assert.ok(getAt(100)!.opacity >= 0.99, `${where} f100`);
      }
      [82, 90, 100, 100.75].forEach((frame) => {
        const values = getPaintedValues(draw({ input, frame, themeName }));
        assert.deepEqual(
          values.map(({ value, isCopy, opacity }) => {
            return { value, isCopy, opacity };
          }),
          input.values.map((value) => {
            return { value, isCopy: false, opacity: 1 };
          }),
          `${where} f${frame}`,
        );
      });
    });
  });
});

test("the other decision is never painted", () => {
  (["default", "holdShown"] as const).forEach((name) => {
    const input: Input = EVIDENCE_INPUTS[name];
    const other =
      input.policy === "widen-to-text"
        ? input.labels.review
        : input.labels.text;
    [12, 82, 100, 115, 128, 165].forEach((frame) => {
      assert.ok(!draw({ input, frame }).includes(other), `${name} f${frame}`);
    });
  });
});
