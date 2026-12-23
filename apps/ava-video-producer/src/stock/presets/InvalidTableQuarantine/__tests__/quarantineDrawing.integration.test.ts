/** The three signals stay apart, and frame and theme alone draw them. */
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
  drawQuarantine,
  INPUTS,
  makeQuarantineElement,
  type InputName,
} from "./quarantineStage";
import type { Input } from "../InvalidTableQuarantine.schema";

/** Smooth lines: a mark's painted edges follow from its path and stroke. */
const SMOOTH = ["classic", "avandar", "heavy-lines", "spaced-heavy"];
/** Forward, backward and scattered seeks across every step. */
const SEEKS = [
  0, 14, 15, 21.5, 28, 29, 60, 78, 95.25, 111, 112, 122, 133, 144, 145, 167,
  144, 121, 100, 77, 29, 20, 10, 150, 40, 179, 112, 14,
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
  const lane = getDrawnStockPaintFromMarkup(unclipped).texts.filter((text) => {
    return text.left > 640;
  });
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
    [29, 112, 150].forEach((frame) => {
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

test("a theme's see-through panel color never lets the rows show", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeScope, {
      patches: [
        {
          other: { video: { semantic: { color: { elevated: "#33445540" } } } },
        },
      ],
      children: createElement(StockGraphic, {
        preset: "invalid-table-quarantine",
        input: INPUTS.default,
        frame: 95,
      }),
    }),
  );
  const panel = markup.indexOf('fill="#33445540"');
  const backing = markup.indexOf("data-read-shutter");
  assert.ok(markup.lastIndexOf("data-literal-value") < backing);
  assert.ok(backing < panel);
  assert.match(
    markup.slice(backing, panel),
    /x="110" y="155" width="520" height="300" fill="#[0-9a-f]{6}"/,
  );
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
