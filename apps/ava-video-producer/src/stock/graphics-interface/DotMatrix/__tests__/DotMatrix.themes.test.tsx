import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import {
  BUILT_IN_THEMES,
  doBoxesMeet,
  THEME_ROWS,
} from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { dotMatrixDenseInput } from "../../../presets/DotMatrix/DotMatrix.fixtures";
import {
  getFilledDots,
  getPaintedCount,
  getVisibleTexts,
  makeCohortInput,
  readCohort,
} from "./cohortDrawing";

/** The picture without the loop fade around it, which a theme may slow down. */
function _getPicture(options: Parameters<typeof readCohort>[0]): string {
  const [picture] = readCohort(options).all("svg > g > g");
  return picture.outerHTML;
}

test("each beat starts settled under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    const early = readCohort({ frame: 11.75, extreme });
    assert.deepEqual(getVisibleTexts(early), [], extreme.name);
    const dot = early.all("[data-cohort-dot]")[0];
    assert.equal(early.opacity(dot), 0, extreme.name);
    const ready = readCohort({ frame: 28, extreme });
    assert.doesNotMatch(ready.markup, /NaN|Infinity/u, extreme.name);
    assert.equal(
      _getPicture({ frame: 28, extreme }),
      _getPicture({ frame: 33.75, extreme }),
      `${extreme.name}: population`,
    );
    assert.equal(
      _getPicture({ frame: 112, extreme }),
      _getPicture({ frame: 150, extreme }),
      `${extreme.name}: hold`,
    );
  });
});

test("the count follows the same frames under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    [
      [34, 1],
      [70, 39],
      [93, 63],
      [94, 64],
    ].forEach(([frame, count]) => {
      const drawing = readCohort({ frame, extreme });
      assert.equal(getFilledDots(drawing).length, count, extreme.name);
      // A theme whose figures cannot fit shows no number, never a wrong one.
      assert.ok(
        [count, undefined].includes(getPaintedCount(drawing)),
        extreme.name,
      );
    });
  });
});

test("Avandar Night paints selected dots citron and remaining dots blue", () => {
  const drawing = readCohort({
    frame: 100,
    extreme: { name: "Avandar Night", themeId: "avandar-night", patches: [] },
  });
  assert.equal(
    drawing.all('[data-cohort-dot="filled"] > circle[fill="#f0ec7c"]').length,
    64,
  );
  assert.equal(
    drawing.all(
      '[data-cohort-dot="neutral"] > circle[fill="#75baff"][fill-opacity="0.3"]',
    ).length,
    36,
  );
  assert.equal(
    drawing.all(
      '[data-cohort-legend] circle[fill="#75baff"][fill-opacity="0.3"]',
    ).length,
    1,
  );
});

test("rings stay clear of the neighboring dots", () => {
  const input = makeCohortInput({ selected: 100, other: 0 });
  THEME_ROWS.forEach((extreme) => {
    const drawing = readCohort({ frame: 70.5, input, extreme });
    const rings = drawing.all("[data-cohort-ring]");
    // Themes without durations have no room for a ring.
    assert.ok(rings.length > 0 || /still|zero/u.test(extreme.name));
    rings.forEach((ring) => {
      const ink = drawing.ink(ring)!;
      drawing.all("[data-cohort-dot]").forEach((dot) => {
        if (dot !== ring.parentElement) {
          const other = drawing.ink(dot.querySelector("circle")!)!;
          assert.equal(doBoxesMeet(ink, other), false, extreme.name);
        }
      });
    });
  });
});

/** A paint value of a text, which curated fonts keep in its style. */
function _getTextPaint(
  options: Readonly<{ text: Element; name: "fill" | "font-size" }>,
): string {
  const { text, name } = options;
  const style = text.getAttribute("style") ?? "";
  const styled = new RegExp(`(?:^|;)${name}:([^;]+)`, "u").exec(style)?.[1];
  return text.getAttribute(name) ?? styled ?? "";
}

function _getLuminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const channel = parseInt(color.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test("legend and note keep their type step and stay readable", () => {
  BUILT_IN_THEMES.forEach((extreme) => {
    const drawing = readCohort({
      frame: 150,
      input: dotMatrixDenseInput,
      extreme,
    });
    const ground = _getLuminance(drawing.all("rect")[0].getAttribute("fill")!);
    const small = drawing.all("text").filter(({ textContent }) => {
      return /^25 |EXAMPLES$|cohort$/iu.test(textContent ?? "");
    });
    assert.equal(small.length, 6, extreme.name);
    small.forEach((text) => {
      const ink = _getLuminance(_getTextPaint({ text, name: "fill" }));
      const [dark, light] = [ink, ground].sort((first, second) => {
        return first - second;
      });
      const contrast = (light + 0.05) / (dark + 0.05);
      const label = `${extreme.name}: ${text.textContent}`;
      assert.ok(contrast >= 4.5, `${label}: ${contrast}`);
      const size = parseFloat(_getTextPaint({ text, name: "font-size" }));
      assert.ok(size >= 13, label);
    });
  });
});

test("a hidden legend still refuses a label no legend could hold", () => {
  const input = {
    ...makeCohortInput({ selected: 3, other: 2 }),
    showLegend: false,
  };
  const getReport = (label: string) => {
    return getStockRequestTextFitReport({
      request: {
        preset: "dot-matrix",
        input: { ...input, groups: [{ ...input.groups[0], label }] },
      },
    });
  };
  assert.equal(getReport("needed now").ok, true);
  const refused = getReport("WWWWWWWW");
  assert.equal(refused.ok, false);
  assert.match(JSON.stringify(refused.issues), /groups\.0\.label/u);
});
