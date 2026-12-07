import assert from "node:assert/strict";
import test from "node:test";
import { propNotEq } from "@avandar/utils";
import { getLiteralUnderlinesFromRun } from "../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "expectation-overlay-check";

type ExpectationFixture =
  (typeof stockContracts)[typeof preset]["fixtures"][number];

function _getExpectationPaint(fixture: ExpectationFixture, font: string) {
  const input = fixture.input;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true);
  return { input, source, motion, report };
}

type ExpectationPaint = ReturnType<typeof _getExpectationPaint>;

function _getExpectedExpectationIds(paint: ExpectationPaint, frame: number) {
  const { input } = paint;
  return [
    "exampleLabel",
    ...input.tests.flatMap((item, index) => {
      return [
        `tests.${index}.label`,
        ...(input.showInputs ? [`tests.${index}.inputLabel`] : []),
        `tests.${index}.labels.expected`,
        `tests.${index}.labels.observed`,
        `tests.${index}.expected`,
        ...(item.observed !== null ? [`tests.${index}.observed`] : []),
        ...(frame >= 109 ? [`tests.${index}.verdict`] : []),
      ];
    }),
  ];
}

function _assertSheetPoses(
  paint: ExpectationPaint,
  markup: string,
  frame: number,
) {
  const { input, motion } = paint;
  const registration = motion.ramp(
    frame,
    43,
    motion.scale(45),
    motion.travel.easing,
  );
  const separation = motion.ramp(
    frame,
    89,
    motion.scale(19),
    motion.travel.easing,
  );
  input.tests.forEach((item, index) => {
    const y = 130 + index * 145;
    const state =
      item.observed === null
        ? "unobserved"
        : item.expected === item.observed
          ? "match"
          : "mismatch";
    const top =
      (input.sheetMotion === "hinge" ? y + 20 : y - 45 + 65 * registration) -
      (state === "match" ? 0 : 39) * separation;
    assert.ok(
      markup.includes(
        `data-expected-sheet="${item.id}" transform="translate(510 ${top})"`,
      ),
    );
  });
}

function _assertExpectationFramePaint(paint: ExpectationPaint, frame: number) {
  const { input, source, report } = paint;
  const markup = fixtures.render(preset, input, source, frame);
  const ids = [...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g)].map(
    (match) => {
      return match[1];
    },
  );
  assert.deepEqual(
    [...ids].sort(),
    _getExpectedExpectationIds(paint, frame).sort(),
  );
  ids.forEach((id) => {
    assertGeospatialSlotPaint(report.layouts[id], markup);
  });
  _assertSheetPoses(paint, markup, frame);
}

test("expectation checked paint retains intrinsic sheet glyphs through lower and hinge poses", () => {
  stockContracts[preset].fixtures
    .filter(propNotEq("id", "dense"))
    .forEach((fixture) => {
      ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
        const paint = _getExpectationPaint(fixture, font);
        [0, 43, 62, 88, 100, 109, 150].forEach((frame) => {
          _assertExpectationFramePaint(paint, frame);
        });
      });
    });
});

test("expectation exact markers and post-table underlines agree with all twelve painted instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    tests: [
      {
        ...base.tests[0],
        expected: "a\tCafe\u0301\r\n",
        observed: "a\tCafe\u0301\r\n",
      },
    ],
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.05);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const layout = report.layouts["tests.0.expected"];
      assert.ok(layout.profile === "generic");
      assert.equal(layout.style.font.fontId, font);
      assert.equal(layout.style.font.weight, Number(weight));
      assert.equal(layout.layout.lines[0].text, "a⇥Café␍↵");
      const markup = fixtures.render(preset, input, source);
      assertGeospatialSlotPaint(layout, markup);
      const underlines = getLiteralUnderlinesFromRun(
        layout.layout.lines[0].run,
      );
      assert.ok(underlines.ok);
      const block = markup.match(
        /data-text-slot="tests.0.expected"[^>]*>.*?<\/text><g[^>]*>(.*?)<\/g>/s,
      );
      assert.ok(block);
      const rectangles = [
        ...block[1].matchAll(
          /data-literal-underline="" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g,
        ),
      ].map((match) => {
        return match.slice(1).map(Number);
      });
      assert.deepEqual(
        rectangles,
        underlines.value.map(({ bounds }) => {
          return [
            layout.slot.x + bounds.xMin,
            layout.slot.y + bounds.yMin,
            bounds.width,
            bounds.height,
          ];
        }),
      );
    });
  });
});
