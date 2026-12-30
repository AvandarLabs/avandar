import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { PERMISSION_INPUTS, permissionStage } from "./permissionStage";

const { draw, getTheme, paintThemes } = permissionStage;

/** The marks that words must also keep clear of, although they are round. */
function _isMark({ data }: Ink): boolean {
  return ["data-grant-token", "data-result-marker", "data-best-grant"].some(
    (name) => {
      return data[name] !== undefined;
    },
  );
}

/** The painted box of everything with a data attribute at a value. */
function _getBox({
  ink,
  name,
  value,
}: Readonly<{ ink: Ink[]; name: string; value: string }>) {
  const box = getUnion(
    ink.filter(({ data }) => {
      return data[name] === value;
    }),
  );
  assert.ok(box, `${name} ${value}`);
  return box;
}

(["default", "dense", "allReasons", "tied"] as const).forEach((name) => {
  test(`no words run into words, marks or the edge in any theme: ${name}`, () => {
    const input = PERMISSION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [34, 69, 139].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(
          listWordClashes({ markup, isMark: _isMark }),
          [],
          where,
        );
      });
    });
  });
});

test("ring and required mark keep apart at one height and are not alike", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 129,
      input: PERMISSION_INPUTS.changed,
      themeName,
    });
    const ink = getPaintedInkFromMarkup(markup);
    const ring = _getBox({ ink, name: "data-result-marker", value: "true" });
    const mark = _getBox({ ink, name: "data-required-notch", value: "editor" });
    const [ringY, markY] = [ring, mark].map(({ top, bottom }) => {
      return (top + bottom) / 2;
    });
    assert.ok(Math.abs(ringY - markY) < 1.5, themeName);
    assert.ok(mark.left - ring.right > 12, `${themeName}: ${mark.left}`);
  });
  const markup = draw({ frame: 129, input: PERMISSION_INPUTS.changed });
  assert.match(markup, /data-result-marker="true"[^>]*><circle/);
  assert.match(markup, /data-required-notch="editor"[^>]*><path/);
});

test("the trace leads to the ring and strikes no grant on its way", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 129,
      input: PERMISSION_INPUTS.tied,
      themeName,
    });
    const ink = getPaintedInkFromMarkup(markup);
    const traces = ink.filter(({ data }) => {
      return data["data-trace"] !== undefined;
    });
    assert.ok(traces.length > 0, themeName);
    const grants = ink.filter(({ data }) => {
      return data["data-grant-token"] ?? data["data-best-grant"];
    });
    traces.forEach((trace) => {
      grants.forEach((grant) => {
        assert.ok(!isOverlapping(trace, grant), themeName);
      });
    });
    const ring = _getBox({ ink, name: "data-result-marker", value: "true" });
    const end = Math.max(
      ...traces.map(({ right }) => {
        return right;
      }),
    );
    assert.ok(end < ring.left && ring.left - end < 12, `${themeName}: ${end}`);
  });
});

test("a grant that does not count never stands out more than one that does", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 129, input: PERMISSION_INPUTS.default, themeName }),
    );
    const getStrength = (id: string): number => {
      return Math.max(
        ...ink.flatMap(({ data, color, opacity }) => {
          return data["data-grant-token"] === id &&
            data["data-grant-sign"] !== "counts"
            ? [getPaintedContrast({ fill: color, opacity, ground })]
            : [];
        }),
      );
    };
    const [restricted, best, ineligible] = ["app", "team", "direct"].map(
      getStrength,
    );
    assert.ok(restricted < best, `${themeName}: ${restricted}, ${best}`);
    assert.ok(ineligible < best, `${themeName}: ${ineligible}, ${best}`);
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [34, 69, 139].forEach((frame) => {
      const input = PERMISSION_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: PERMISSION_INPUTS.default, themeName }),
    );
    return ["Fictional shared report", "Edit", "Action denied"].map((label) => {
      return texts.find(propEq("label", label))?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [20, 14, 18]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size > 18, `${size}`);
  });
});
