/** The cache reads in nested crops and draws from frame and theme alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { getCacheSceneFromFrame } from "../getCacheSceneFromFrame";
import {
  drawCache,
  getAddedOutlineInkFromMarkup,
  getCacheFrameFromMarkup,
  getMotionFromThemeName,
  getPortsFromMarkup,
  getQuarterFrames,
  INPUTS,
  makeCacheElement,
} from "./cacheStage";
import { getPaintedRoutePointsFromMarkup } from "./getPaintedRoutePointsFromMarkup";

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

["rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`every hand-drawn line keeps to its place on the canvas under ${themeName}`, () => {
    (["default", "two-new", "dense"] as const).forEach((name) => {
      const input = INPUTS[name];
      const tableBottom = 334 + 44 * input.columns[0].cells.length;
      [0, 45, 85, 110, 129, 137, 150].forEach((frame) => {
        const markup = drawCache({ frame, input, themeName });
        const lines = getHandDrawnInkFromMarkup(markup);
        assert.ok(lines.length > 5, "the theme draws by hand");
        lines.forEach(({ left, top, right, bottom }) => {
          const label = `${name} f${frame}: ${left} ${top} ${right} ${bottom}`;
          assert.ok(left >= 50 && right <= 910, label);
          assert.ok(top >= 45 && bottom <= tableBottom + 7, label);
        });
      });
    });
  });
});

["heavy-lines", "rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`the outline around what was added runs over no text under ${themeName}`, () => {
    (["default", "two-new", "dense"] as const).forEach((name) => {
      const markup = drawCache({ frame: 129, input: INPUTS[name], themeName });
      const { texts } = getDrawnStockPaintFromMarkup(markup);
      const ink = getAddedOutlineInkFromMarkup(markup);
      assert.ok(ink.length >= 4);
      texts.forEach((text) => {
        const label = `${name}: ${text.label} at ${text.left} ${text.top}`;
        assert.ok(
          ink.every((stroke) => {
            return (
              stroke.left >= text.right ||
              stroke.right <= text.left ||
              stroke.top >= text.bottom ||
              stroke.bottom <= text.top
            );
          }),
          label,
        );
      });
    });
  });
});

["classic", "heavy-lines"].forEach((themeName) => {
  test(`a port ends above the table's outline under ${themeName}`, () => {
    [45, 85].forEach((frame) => {
      const input = INPUTS.default;
      const markup = drawCache({ frame, input, themeName });
      const [, y, strokeWidth] = markup
        .match(
          /data-cache-table="one"[^>]* y="([^"]*)"[^>]* stroke-width="([^"]*)"/,
        )!
        .map(Number);
      const ports = getPortsFromMarkup(markup);
      assert.ok(ports.length > 0);
      ports.forEach(({ top, bottom }) => {
        assert.ok(bottom <= y - strokeWidth / 2, `f${frame}: ${bottom}`);
        assert.ok(top > 225, `f${frame}: ${top}`);
      });
    });
  });
});

/** Every route of the default input: its marker, its ends and its span. */
const ROUTES = [
  {
    marker: 'data-requested-column="name"',
    ends: { startX: 260, endX: 312 },
    span: { from: 29, to: 41 },
  },
  {
    marker: 'data-missing-route="value"',
    ends: { startX: 700, endX: 480 },
    span: { from: 61, to: 79 },
  },
];

/** How far along a route its furthest paint is, give or take a corner. */
function _getReach({
  painted,
  ends: { startX, endX },
}: Readonly<{
  painted: ReturnType<typeof getPaintedRoutePointsFromMarkup>;
  ends: (typeof ROUTES)[number]["ends"];
}>): number {
  const turn = 225 - 178;
  return Math.max(
    0,
    ...painted.map(({ x, y }) => {
      if (y > 230) {
        return turn + Math.abs(endX - startX) + y - 225;
      }
      const across = Math.abs(x - startX);
      return across > 10 ? turn + across : y - 178;
    }),
  );
}

["rough-lines", "wildest-lines"].forEach((themeName) => {
  ROUTES.forEach(({ marker, ends, span }) => {
    test(`a hand-drawn route reaches its port only as it arrives: ${marker} under ${themeName}`, () => {
      const input = INPUTS.default;
      const motion = getMotionFromThemeName(themeName);
      const getReach = (frame: number): number => {
        const markup = drawCache({ frame, input, themeName });
        const painted = getPaintedRoutePointsFromMarkup({ markup, marker });
        return _getReach({ painted, ends });
      };
      const total = getReach(span.to);
      assert.ok(total > 60 + Math.abs(ends.endX - ends.startX), `${total}`);
      const frames = getQuarterFrames({ ...span, to: span.to - 0.25 });
      frames.forEach((frame) => {
        const scene = getCacheSceneFromFrame({ frame, input, motion });
        const progress = scene.requestProgress ?? scene.missingProgress ?? 0;
        const reach = getReach(frame);
        const label = `f${frame}: ${reach} of ${progress * total}`;
        assert.ok(reach <= progress * total + 2, label);
        assert.ok(reach >= progress * total - 12, label);
      });
    });
  });
});

test("a route is painted over the table, so a wobbling edge never hides a port", () => {
  [45, 85].forEach((frame) => {
    const input = INPUTS.default;
    const markup = drawCache({ frame, input, themeName: "wildest-lines" });
    const table = markup.indexOf("data-cache-table");
    const route = markup.search(/data-(requested-column|missing-route)/);
    assert.ok(route > table, `f${frame}`);
  });
});

test("the set notation stays above the requests at every type size", () => {
  const getNotation = (themeName: string) => {
    return [45, 85, 150].map((frame) => {
      const markup = drawCache({ frame, input: INPUTS.default, themeName });
      const { notation } = getCacheFrameFromMarkup(markup);
      const drawn = getDrawnStockPaintFromMarkup(markup).texts.find(
        ({ label }) => {
          return label === notation;
        },
      );
      assert.ok(drawn, `f${frame} under ${themeName}`);
      return drawn;
    });
  };
  ["classic", "font-step-xl-at-36", "font-step-xl-at-96"].forEach(
    (themeName) => {
      getNotation(themeName).forEach(({ left, top, right, bottom }) => {
        const label = `${themeName}: ${left} ${top} ${right} ${bottom}`;
        assert.ok(top >= 0 && bottom <= 52, label);
        assert.ok(left >= 50 && right <= 240, label);
      });
    },
  );
  assert.match(
    drawCache({ frame: 45, input: INPUTS.default }),
    /data-set-notation="true"[^>]* font-size="18"/,
  );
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
