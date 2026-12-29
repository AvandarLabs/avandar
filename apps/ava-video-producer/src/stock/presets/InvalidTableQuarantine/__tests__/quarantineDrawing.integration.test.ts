/** The three signals stay apart, and frame and theme alone draw them. */
import assert from "node:assert/strict";
import test from "node:test";
import { propGt } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import {
  drawQuarantine,
  getMarkupWithoutAttempt,
  getQuarantineFrameFromMarkup,
  INPUTS,
  makeQuarantineElement,
  type InputName,
} from "./quarantineStage";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../InvalidTableQuarantine.schema";

/** Smooth lines: a mark's painted edges follow from its path and stroke. */
const SMOOTH = ["classic", "avandar", "heavy-lines", "spaced-heavy"];
/** Forward, backward and scattered seeks across every step. */
const SEEKS = [
  0, 14, 15, 21.5, 28, 29, 38, 47, 60, 78, 95.25, 111, 112, 122, 133, 144, 145,
  167, 144, 121, 100, 77, 29, 20, 10, 150, 40, 179, 112, 14,
];

/** Copy that still fits when a theme spaces its letters far apart. */
const SHORT_INPUT = {
  ...INPUTS.default,
  labels: { readable: "A", invalid: "A", blocked: "A", reload: "A" },
};

type Span = { top: number; bottom: number };

/** The heights a mark paints between, its stroke and its joins included. */
function _getMarkSpan({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): Span {
  const mark = markup.match(
    new RegExp(`data-${marker}="[^"]*"><path d="([^"]*)"[^>]*`),
  );
  assert.ok(mark, `${marker} is not drawn`);
  const heights = [...mark[1].matchAll(/[Mlm]\s?\S+ (\S+)/g)].reduce<number[]>(
    (passed, [, step]) => {
      return [...passed, (passed.at(-1) ?? 0) + Number(step)];
    },
    [],
  );
  // A mitred corner of a check reaches this far past its point.
  const reach = 0.75 * Number(mark[0].match(/stroke-width="([^"]*)"/)![1]);
  return {
    top: Math.min(...heights) - reach,
    bottom: Math.max(...heights) + reach,
  };
}

function _getTextSpan({
  markup,
  label,
}: Readonly<{ markup: string; label: "side" | "reload" }>): Span {
  const unclipped = markup.replaceAll(/ clip-path="[^"]*"/g, "");
  const lane = getDrawnStockPaintFromMarkup(unclipped).texts.filter(
    propGt("left", 640),
  );
  assert.equal(lane.length, 2, "one state and one reload label");
  return lane[label === "side" ? 0 : 1];
}

SMOOTH.forEach((themeName) => {
  test(`state, attempt and reload each keep their own place under ${themeName}`, () => {
    const inputs: Input[] =
      themeName === "spaced-heavy"
        ? [SHORT_INPUT]
        : [INPUTS.default, INPUTS.dense, INPUTS.changed];
    inputs.forEach((input) => {
      const markup = drawQuarantine({ frame: 150, input, themeName });
      const inOrder = [
        _getTextSpan({ markup, label: "side" }),
        _getMarkSpan({ markup, marker: "attempt-outcome" }),
        _getMarkSpan({ markup, marker: "reload-outcome" }),
        _getTextSpan({ markup, label: "reload" }),
      ];
      inOrder.forEach(({ top }, index) => {
        assert.ok(index === 0 || top > inOrder[index - 1].bottom, `${index}`);
      });
    });
  });
});

test("both outcomes of the attempt keep the attempt's color, not the reload's", () => {
  (["failed", "completed"] as const).forEach((outcome) => {
    const input = {
      ...INPUTS.default,
      attempt: { ...INPUTS.default.attempt, outcome },
    };
    [47, 112, 150].forEach((frame) => {
      const markup = drawQuarantine({ frame, input });
      assert.match(
        markup,
        new RegExp(`data-attempt-outcome="${outcome}"><path[^>]*#f0ba83`),
      );
    });
    assert.match(
      drawQuarantine({ frame: 150, input }),
      /data-reload-outcome="complete"><path[^>]*#51a7ff/,
    );
  });
});

test("no see-through color of a theme lets anything behind the shutter show", () => {
  const color = { ground: "#0b131a40", elevated: "#33445540" };
  [28, 60, 95, 112, 121, 133].forEach((frame) => {
    const { shutter, contents, values } = getQuarantineFrameFromMarkup(
      renderToStaticMarkup(
        createElement(VideoThemeScope, {
          patches: [{ other: { video: { semantic: { color } } } }],
          children: createElement(StockGraphic, {
            preset: "invalid-table-quarantine",
            input: INPUTS.default,
            frame,
          }),
        }),
      ),
    );
    assert.deepEqual(values, [], `f${frame}`);
    assert.ok(shutter, `f${frame}`);
    assert.ok((contents?.top ?? 455) >= shutter.bottom, `f${frame}`);
  });
});

["rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`every hand-drawn line keeps to its place on the canvas under ${themeName}`, () => {
    (["default", "dense", "changed"] as const).forEach((name) => {
      [0, 21, 60, 95, 133, 150].forEach((frame) => {
        const input = INPUTS[name];
        const markup = getMarkupWithoutAttempt(
          drawQuarantine({ frame, input, themeName }),
        );
        const lines = getHandDrawnInkFromMarkup(markup);
        assert.ok(lines.length > 3, "the theme draws by hand");
        lines.forEach(({ left, top, right, bottom }) => {
          const label = `${name} f${frame}: ${left} ${top} ${right} ${bottom}`;
          // The table's frame starts at 100 and 146, the route ends at 940
          // and 485, and a line's own ink reaches a little past them.
          assert.ok(left >= 97 && right <= 946, label);
          assert.ok(top >= 143 && bottom <= 491, label);
        });
      });
    });
  });
});

test("the theme's type scale leaves every text at its own size", () => {
  const draw = (patches: VideoThemePatch[]): string => {
    return renderToStaticMarkup(
      createElement(VideoThemeScope, {
        patches,
        children: createElement(StockGraphic, {
          preset: "invalid-table-quarantine",
          input: INPUTS.default,
          frame: 150,
        }),
      }),
    );
  };
  const fontSizes = Object.fromEntries(
    ["md", "xl", "2xl"].map((step) => {
      return [step, "96px"];
    }),
  );
  const getSizes = (markup: string) => {
    return [...markup.matchAll(/ font-size="([^"]*)"/g)].map(([, size]) => {
      return size;
    });
  };
  assert.ok(getSizes(draw([])).length > 0);
  assert.deepEqual(getSizes(draw([{ fontSizes }])), getSizes(draw([])));
});

test("the shutter has joints that travel with its edge", () => {
  const getHeights = (frame: number): number[] => {
    const markup = drawQuarantine({ frame, input: INPUTS.default });
    return [...markup.matchAll(/d="M110 (\S+) h520"/g)].map(([, y]) => {
      return Number(y);
    });
  };
  assert.deepEqual(getHeights(60), [405, 355, 305, 255, 205, 455]);
  const [first, second, ...rest] = getHeights(133);
  const edge = rest.at(-1) ?? second;
  assert.ok(edge < 455 && edge > 155);
  assert.ok(Math.abs(edge - first - 50) < 1e-9);
});

test("one mounted table seeks to the same picture as a fresh drawing", async (context) => {
  const mounted = mountSessionInDom(context);
  const names: InputName[] = ["default", "changed", "failed-no-reload"];
  const visits = ["classic", "slow-tempo", "rough-lines"].flatMap(
    (themeName) => {
      return names.flatMap((name) => {
        return SEEKS.map((frame) => {
          return { themeName, name, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, { themeName, name, frame }) => {
    await previous;
    const element = makeQuarantineElement({
      frame,
      input: INPUTS[name],
      themeName,
    });
    assert.equal(
      await mounted.draw(element),
      await mounted.drawFresh(element),
      `${name} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

test("no step of the quarantine draws a value the theme does not set", () => {
  assert.deepEqual(
    SentinelVideoTheme.findClassicValuesAcrossFrames({
      frames: [10, 21, 28, 50, 95, 112, 121, 133, 144, 150],
      render: (frame) => {
        return renderToStaticMarkup(
          createElement(VideoThemeScope, {
            patches: [SentinelVideoTheme.SENTINEL_THEME],
            children: createElement(StockGraphic, {
              preset: "invalid-table-quarantine",
              input: INPUTS.default,
              frame,
            }),
          }),
        );
      },
    }),
    [],
  );
});
