import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  chargeStage,
  DIFFERING_INPUTS,
  getMarkupWithoutWhitespaceMarks,
  MATCHED_INPUTS,
} from "./chargeStage";
import { getMarkedInk, getMarkedBox } from "./getMarkedInk";
import type { Input } from "../ChargeReferenceAlignment.schema";

const { draw, makeElement, timingThemes } = chargeStage;
type Shot = { input?: Input; frame: number; themeName?: string };

const FIELDS = [
  "procedureCode",
  "providerKey",
  "payerKey",
  "periodLabel",
  "quantity",
];

function _draw({
  input = MATCHED_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** Checks that a label is painted from its cue on, whole at once. */
function _assertComesWhole({
  label,
  cue,
  ...shot
}: Omit<Shot, "frame"> & { label: string; cue: number }): void {
  const getOpacities = (frame: number) => {
    return listWordOpacities(_draw({ ...shot, frame }))
      .filter(propEq("label", label))
      .map(({ opacity }) => {
        return opacity;
      });
  };
  const where = `${shot.themeName} ${label}`;
  assert.deepEqual(getOpacities(cue - 0.25), [], where);
  const opacities = getOpacities(cue);
  assert.ok(opacities.length > 0 && Math.min(...opacities) >= 0.9, where);
}

/** How far the reference cell of a field is from the billed one. */
function _getGap({
  field,
  ...shot
}: Readonly<Shot & { field: string }>): number {
  const markup = _draw(shot);
  const find = (source: string) => {
    const mark = { name: `data-${source}-window`, value: field };
    return getMarkedBox({ markup, mark })!;
  };
  return find("reference").left - find("invoice").right;
}

test("the verdict comes at f77 and not before", () => {
  timingThemes.forEach((themeName) => {
    [
      { input: MATCHED_INPUTS.default, label: "Same comparison context" },
      {
        input: DIFFERING_INPUTS.changed.input,
        label: "Context does not match",
      },
    ].forEach(({ input, label }) => {
      _assertComesWhole({ input, themeName, label, cue: 77 });
      [12, 14, 37, 60].forEach((frame) => {
        const labels = _getLabels({ input, frame, themeName });
        assert.ok(!labels.includes(label), `${themeName} f${frame}`);
      });
    });
  });
});

test("equal rows meet one after another and are all in place at f77", () => {
  timingThemes.forEach((themeName) => {
    FIELDS.forEach((field, index) => {
      const start = _getGap({ field, frame: 12, themeName });
      const cue = 38 + 8 * index;
      const where = `${themeName} ${field}`;
      assert.ok(start >= 20, `${where} starts apart: ${start}`);
      assert.equal(_getGap({ field, frame: cue, themeName }), start, where);
      const landed = _getGap({ field, frame: cue + 7, themeName });
      assert.ok(landed < 6, `${where} lands: ${landed}`);
      const early = _getGap({ field, frame: cue + 6.75, themeName });
      assert.ok(early > landed, `${where} is early`);
      assert.equal(_getGap({ field, frame: 165, themeName }), landed, where);
      getQuarterFrames({ from: cue, to: cue + 7 }).reduce((before, frame) => {
        const gap = _getGap({ field, frame, themeName });
        assert.ok(gap <= before + 1e-6 && gap >= landed - 1e-6, where);
        return gap;
      }, start);
    });
  });
});

test("a differing row stays out with a notch on every frame", () => {
  timingThemes.forEach((themeName) => {
    Object.entries(DIFFERING_INPUTS).forEach(([name, { input, fields }]) => {
      const marked = [37.75, 77, 125, 165].map((frame) => {
        const markup = _draw({ input, frame, themeName });
        return FIELDS.filter((field) => {
          const mark = { name: "data-mismatch-notch", value: field };
          return getMarkedInk({ markup, mark }).length > 0;
        });
      });
      const where = `${themeName} ${name}`;
      assert.deepEqual(marked, [[], fields, fields, fields], where);
      FIELDS.forEach((field) => {
        const start = _getGap({ input, field, frame: 12, themeName });
        const end = _getGap({ input, field, frame: 125, themeName });
        const isOut = Math.abs(end - start) < 5;
        assert.equal(isOut, fields.includes(field), `${where} ${field}`);
      });
    });
  });
});

test("no amount and no bar before f78, and the bars grow from there", () => {
  const getWidths = (shot: Readonly<Shot>) => {
    return [
      ..._draw(shot).matchAll(/<rect data-amount-ruler[^>]*width="([^"]*)"/g),
    ].map(([, width]) => {
      return Number(width);
    });
  };
  timingThemes.forEach((themeName) => {
    [12, 14, 60, 77, 77.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      ["84.00", "60.00", "demo credits"].forEach((label) => {
        assert.ok(!labels.includes(label), `${themeName} f${frame} ${label}`);
      });
      assert.deepEqual(getWidths({ frame, themeName }), []);
    });
    ["84.00", "60.00", "demo credits"].forEach((label) => {
      _assertComesWhole({ themeName, label, cue: 78 });
    });
    const first = getWidths({ frame: 78, themeName });
    assert.ok(Math.min(...first) > 0 && Math.max(...first) < 200, themeName);
    const [billed, reference] = getWidths({ frame: 114, themeName });
    assert.ok(Math.abs(billed - 600) < 1e-6, themeName);
    assert.ok(Math.abs(reference - 3000 / 7) < 1e-6, themeName);
    getQuarterFrames({ from: 78, to: 114 }).reduce((before, frame) => {
      const [width] = getWidths({ frame, themeName });
      assert.ok(width >= before - 1e-6 && width <= 600 + 1e-6, themeName);
      return width;
    }, 0);
  });
});

test("the difference comes whole at f115 with its bracket", () => {
  timingThemes.forEach((themeName) => {
    ["+24.00", "Billed minus reference", "Difference requires review"].forEach(
      (label) => {
        _assertComesWhole({ themeName, label, cue: 115 });
      },
    );
    const mark = { name: "data-difference-bracket" };
    const getInk = (frame: number) => {
      return getMarkedInk({ markup: _draw({ frame, themeName }), mark });
    };
    assert.deepEqual(getInk(114.75), [], themeName);
    assert.ok(getInk(115).length > 0, themeName);
  });
});

test("cases that differ get two amounts and never a difference or review", () => {
  timingThemes.forEach((themeName) => {
    Object.entries(DIFFERING_INPUTS).forEach(([name, { input }]) => {
      [77, 78, 100, 115, 125, 165].forEach((frame) => {
        const markup = _draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.doesNotMatch(
          markup,
          /data-difference|data-amount-ruler|data-amount-zero/,
          where,
        );
        const labels = getWordsFromMarkup(markup).map(({ label }) => {
          return label;
        });
        assert.ok(!labels.includes(input.copy.review), where);
        assert.ok(!labels.includes(input.copy.difference), where);
        assert.ok(!labels.includes(input.copy.matched), where);
      });
    });
    const { input } = DIFFERING_INPUTS.changed;
    ["84.00", "60.00"].forEach((label) => {
      _assertComesWhole({ input, themeName, label, cue: 78 });
    });
  });
});

test("equal amounts read 0.00 without a bracket or a review", () => {
  const input = MATCHED_INPUTS.equalAmounts;
  timingThemes.forEach((themeName) => {
    _assertComesWhole({ input, themeName, label: "0.00", cue: 115 });
    const markup = _draw({ input, frame: 150, themeName });
    assert.doesNotMatch(markup, /data-difference-bracket/, themeName);
    assert.doesNotMatch(markup, /Difference requires review/, themeName);
  });
});

test("a hidden difference keeps both amounts and the review", () => {
  const input = MATCHED_INPUTS.hiddenDifference;
  const labels = _getLabels({ input, frame: 150 });
  ["84.00", "60.00", "Difference requires review"].forEach((label) => {
    assert.ok(labels.includes(label), label);
  });
  ["+24.00", "Billed minus reference"].forEach((label) => {
    assert.ok(!labels.includes(label), label);
  });
});

test("everything rests from f115 and stays readable", () => {
  timingThemes.forEach((themeName) => {
    [MATCHED_INPUTS.default, DIFFERING_INPUTS.twoDifferences.input].forEach(
      (input) => {
        assert.equal(
          _draw({ input, frame: 116, themeName }),
          _draw({ input, frame: 165, themeName }),
          themeName,
        );
      },
    );
  });
});

test("words and marks stay clear of each other on every frame", () => {
  const inputs = [
    MATCHED_INPUTS.default,
    MATCHED_INPUTS.dense,
    MATCHED_INPUTS.lowerBill,
    DIFFERING_INPUTS.twoDifferences.input,
    DIFFERING_INPUTS.denseDiffering.input,
  ];
  inputs.forEach((input, index) => {
    Array.from({ length: 53 }, (_, step) => {
      return 12 + step * 2;
    }).forEach((frame) => {
      const markup = getMarkupWithoutWhitespaceMarks(_draw({ input, frame }));
      assert.deepEqual(listWordClashes({ markup }), [], `${index} f${frame}`);
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 77, 76, 12, 78, 101, 115, 179, 0, 55, 80];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: MATCHED_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
