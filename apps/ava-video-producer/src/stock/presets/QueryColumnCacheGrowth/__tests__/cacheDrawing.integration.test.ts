/** The cache reads in nested crops and draws from frame and theme alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import {
  drawCache,
  getCacheFrameFromMarkup,
  INPUTS,
  makeCacheElement,
} from "./cacheStage";

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** What a nested view shows once it has moved to the table. */
const TABLE_CROP = { left: 65, right: 895, top: 253, bottom: 577 };
/** Forward, backward and scattered seeks across every step. */
const SEEKS = [
  12, 29, 35.5, 41, 42, 60, 61, 70.25, 79, 96, 97, 110, 128, 129, 137, 146, 150,
  167, 130, 128, 98, 80, 62, 43, 30, 0, 140, 66, 179, 100,
];

BUILT_IN.forEach((themeName) => {
  test(`a nested view of the table reads whole at stock f139.5 and f150 under ${themeName}`, () => {
    [139.5, 150].forEach((frame) => {
      const markup = drawCache({ frame, input: INPUTS.nested, themeName });
      const { texts } = getDrawnStockPaintFromMarkup(markup);
      const inCrop = texts.filter(({ top }) => {
        return top > TABLE_CROP.top && top < TABLE_CROP.bottom - 30;
      });
      const labels = inCrop.map(({ label }) => {
        return label;
      });
      ["Case", "District", "Items"].forEach((heading) => {
        assert.ok(labels.includes(heading), `${heading} at f${frame}`);
      });
      assert.equal(
        labels.filter((label) => {
          return label === "HF-02";
        }).length,
        2,
      );
      inCrop.forEach(({ left, right, top, bottom, label }) => {
        assert.ok(left >= TABLE_CROP.left && right <= TABLE_CROP.right, label);
        assert.ok(top >= TABLE_CROP.top && bottom <= TABLE_CROP.bottom, label);
      });
    });
  });
});

BUILT_IN.forEach((themeName) => {
  test(`a waiting column holds its own heading and no value under ${themeName}`, () => {
    (["default", "two-new", "dense", "nested"] as const).forEach((name) => {
      const input = INPUTS[name];
      const markup = drawCache({ frame: 99.55, input, themeName });
      const { pending } = getCacheFrameFromMarkup(markup);
      const { texts } = getDrawnStockPaintFromMarkup(markup);
      pending.forEach(({ id, left, right }) => {
        const inside = texts.filter((text) => {
          return text.right > left && text.left < right && text.top > 250;
        });
        const { label } = input.columns.find((column) => {
          return column.id === id;
        })!;
        assert.deepEqual(
          inside
            .filter(({ top }) => {
              return top < 560;
            })
            .map((text) => {
              return text.label;
            }),
          [label],
        );
        assert.ok(inside[0].left >= left && inside[0].right <= right, name);
        assert.ok(inside[0].top >= 265 && inside[0].bottom <= 334, name);
      });
    });
  });
});

test("the study's early view shows a routed request before the table grows", () => {
  const at = (frame: number) => {
    return getCacheFrameFromMarkup(drawCache({ frame, input: INPUTS.nested }));
  };
  const early = at(80.85);
  assert.equal(early.tableWidth, 336);
  assert.equal(early.pending.length, 1);
  assert.equal(at(127.6).columnIds.length, 2);
  assert.equal(at(139.5).columnIds.length, 3);
});

test("one mounted cache seeks to the same picture as a fresh drawing", async (context) => {
  const mounted = mountSessionInDom(context);
  const visits = ["classic", "slow-tempo", "figtree-studio"].flatMap(
    (themeName) => {
      return (["default", "dense", "blank"] as const).flatMap((name) => {
        return SEEKS.map((frame) => {
          return { themeName, name, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, { themeName, name, frame }) => {
    await previous;
    const element = makeCacheElement({ frame, input: INPUTS[name], themeName });
    assert.equal(
      await mounted.draw(element),
      await mounted.drawFresh(element),
      `${name} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

test("no step of the cache draws a value the theme does not set", () => {
  assert.deepEqual(
    SentinelVideoTheme.findClassicValuesAcrossFrames({
      frames: [35, 45, 70, 85, 110, 131, 137, 150],
      render: (frame) => {
        return renderToStaticMarkup(
          createElement(VideoThemeScope, {
            patches: [SentinelVideoTheme.SENTINEL_THEME],
            children: createElement(StockGraphic, {
              preset: "query-column-cache-growth",
              input: INPUTS["two-new"],
              frame,
            }),
          }),
        );
      },
    }),
    [],
  );
});
