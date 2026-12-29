import assert from "node:assert/strict";
import test from "node:test";
import {
  barRaceChangedInput,
  barRaceDefaultInput,
  barRaceFixtures,
} from "../../../presets/BarRace/BarRace.fixtures";
import {
  createOneBarRequest,
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getCalloutTexts } from "./barRaceMarkup";
import type { StockRequest } from "../../../contracts/StockContract.types";

const THEME_IDS = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Passes its target twice, which would count past the end of the scale. */
const OVERSHOOTING = { easing: [0.3, 2, 0.6, 2] };

function _makeRequest(label: string): StockRequest {
  return {
    preset: "bar-race",
    input: {
      ...barRaceDefaultInput,
      bars: barRaceDefaultInput.bars.map((bar) => {
        return { ...bar, label };
      }),
    },
  };
}

/** The slots of a request that a theme refuses, each with its reason. */
function _getRefusals({
  request,
  themeId,
}: Readonly<{ request: StockRequest; themeId: string }>): string[] {
  const outerSource = getSourceWithThemePatch(themeId, {});
  const { issues } = getRenderedTextFitReport({ request, outerSource });
  return [
    ...new Set(
      issues.map(({ slotId, reason }) => {
        return `${slotId}: ${reason}`;
      }),
    ),
  ];
}

THEME_IDS.forEach((themeId) => {
  test(`every shipped example fits under ${themeId}`, () => {
    barRaceFixtures.forEach(({ id, input }) => {
      const request: StockRequest = { preset: "bar-race", input };
      assert.deepEqual(_getRefusals({ request, themeId }), [], id);
    });
  });

  test(`names fit the same width as ever under ${themeId}`, () => {
    const outerSource = getSourceWithThemePatch(themeId, {});
    ["illicit fill", "Little Fall"].forEach((label) => {
      const request = _makeRequest(label);
      const report = getRenderedTextFitReport({ request, outerSource });
      const { x, width } = report.layouts["bars.0.label"]?.slot ?? {};
      assert.deepEqual({ x, width }, { x: 783, width: 113 }, label);
      assert.deepEqual(_getRefusals({ request, themeId }), [], label);
    });
    const refused = _getRefusals({
      request: _makeRequest("W".repeat(12)),
      themeId,
    });
    assert.ok(refused.includes("bars.0.label: word-overflow"), `${refused}`);
  });
});

test("a classic value of any type size is drawn whole in its callout", () => {
  const request = createOneBarRequest();
  const outerSource = getSourceWithThemePatch("classic", {
    other: {
      video: {
        semantic: {
          motion: { reveal: OVERSHOOTING, travel: OVERSHOOTING },
          text: { graphic: { code: { size: "200" } } },
        },
      },
    },
  });
  const [, size, figure] =
    drawStock(request, outerSource, 24).match(
      /<text\b[^>]*x="783"[^>]*font-size="([\d.]+)"[^>]*>(\d+)<\/text>/u,
    ) ?? [];
  // It stays on the scale and is only as large as its row allows.
  assert.ok(Number(figure) > 0 && Number(figure) <= 100, figure);
  assert.ok(Number(size) > 21 && Number(size) < 77, size);
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(report.layouts["bars.0.value"]?.slot.role.fontId, "courier");
});

/** Every size a value was ever drawn in, up to far more than its row. */
const VALUE_SIZES = ["64", "78", "90", "96", "120", "200"];

THEME_IDS.forEach((themeId) => {
  test(`values of any type size are drawn whole under ${themeId}`, () => {
    const requests: ReadonlyArray<readonly [string, StockRequest]> = [
      ["10", { preset: "bar-race", input: barRaceChangedInput }],
      ["100", createOneBarRequest()],
    ];
    VALUE_SIZES.forEach((size) => {
      const outerSource = getSourceWithThemePatch(themeId, {
        other: {
          video: {
            semantic: {
              motion: { reveal: OVERSHOOTING },
              text: { graphic: { code: { size } } },
            },
          },
        },
      });
      requests.forEach(([settled, request]) => {
        const report = getRenderedTextFitReport({ request, outerSource });
        assert.deepEqual(report.issues, [], `${size} for ${settled}`);
        const drawn = [12, 13, 14, 24, 41, 150].map((frame) => {
          const markup = drawStock(request, outerSource, frame);
          const [, value] = getCalloutTexts(markup);
          assert.match(value.text, /^\d+$/u, `${size} f${frame}`);
          assert.ok(value.left === 783 && value.right <= 960, `${value.right}`);
          return value.fontSize;
        });
        // One size throughout, and never larger than the row has room for.
        assert.equal(new Set(drawn).size, 1, `${size}: ${drawn}`);
        assert.ok(drawn[0] > 40 && drawn[0] < 77, `${size}: ${drawn[0]}`);
      });
    });
  });
});

test("a value is only as small as the figures its bar can reach", () => {
  // Figures this far apart run out of width before they run out of height.
  const code = { size: "90", letterSpacing: 0.3 };
  const outerSource = getSourceWithThemePatch("figtree-studio", {
    other: { video: { semantic: { text: { graphic: { code } } } } },
  });
  const [bar] = barRaceChangedInput.bars;
  const [two, three] = [bar.end, 100].map((end) => {
    const request: StockRequest = {
      preset: "bar-race",
      input: { ...barRaceChangedInput, bars: [{ ...bar, end }] },
    };
    const { issues, layouts } = getRenderedTextFitReport({
      request,
      outerSource,
    });
    assert.deepEqual(issues, []);
    return layouts["bars.0.value"]?.slot.fontSize ?? 0;
  });
  assert.ok(two > three + 5, `${two} for two figures, ${three} for three`);
});
