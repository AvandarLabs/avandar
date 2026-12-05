import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import classicTheme from "../../../../themes/classic.theme.json";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { StockGraphic } from "../../StockGraphic/StockGraphic";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
} from "../getRenderedTextFitReport/getRenderedTextFitReport";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
// Theme-specific fixture rejections use a theme prefix.
const REJECTED_FIXTURES: Partial<Record<StockPresetId, readonly string[]>> = {
  "metric-counter": [],
  "network-graph": [],
  "decision-fork": ["dense"],
  "aid-cargo-mode-handoff": [],
  "community-coordination-table": [],
  "event-bus": [],
  "bar-race": [],
  "code-focus": [],
  "terminal-type": [],
  "argument-bridge": ["dense"],
  "paired-contrast": ["dense"],
  "geometry-detail-budget": [],
  "capability-matrix": ["dense", "inter-studio:changed"],
  "contribution-weave": [],
  "provenance-peelback": [],
  "qualify-apparent-conflict": ["dense"],
  "contact-window-overlap": ["dense"],
  "convoy-route-detour": [],
  "retail-shelf-replenishment": [],
};

Object.entries(REJECTED_FIXTURES).forEach(([preset, rejected]) => {
  const contract = stockContracts[preset as StockPresetId];
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId} measures own text boxes`, () => {
      assert.equal(contract.textLayout, undefined);
      assert.ok("renderTextFit" in contract && contract.renderTextFit === true);
      const theme = VideoThemeSnapshots.fromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
      });
      const source = VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [preset],
      });
      const inputs = [
        { id: "__default", input: contract.defaultInput },
        ...contract.fixtures,
      ];
      inputs.forEach(({ id, input }) => {
        const request = { preset, input, schemaVersion: 1 } as StockRequest;
        const rendered = getRenderedTextFitReport({ request, theme });
        const published = getStockRequestTextFitReport({ request, theme });
        const expected = !_isRejectedFixture(rejected, themeId, id);
        assert.equal(
          rendered.ok,
          expected,
          `${id}: ${JSON.stringify(rendered.issues)}`,
        );
        assert.equal(published.ok, expected, id);
        if (expected) {
          assert.notEqual(published.filmFontSignature, "");
          DEFAULT_TEXT_FIT_FRAMES.forEach((frame) => {
            assert.doesNotThrow(() => {
              return _drawStock(request, source, frame);
            });
          });
        }
      });
    });
  });
});

function _isRejectedFixture(
  rejected: readonly string[],
  themeId: (typeof THEME_IDS)[number],
  id: string,
): boolean {
  return (
    themeId !== "classic" &&
    (rejected.includes(id) || rejected.includes(`${themeId}:${id}`))
  );
}

test("a parcel ordinal that exceeds its own box fails preflight and drawing", () => {
  const preset = "aid-cargo-mode-handoff";
  const outerSource = _withThemePatch(
    "figtree-studio",
    _createGraphicTextPatch({ value: { size: "103" } }),
  );
  const request = { preset, schemaVersion: 1 } as const;
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [40],
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "parcels.0.ordinal" && issue.reason === "word-overflow"
      );
    }),
  );
  assert.throws(() => {
    return _drawStock(request, outerSource, 40);
  }, /parcels\.0\.ordinal.*overflow/);
});

test("Classic network details retain the original 170-unit width gate", () => {
  const preset = "network-graph";
  const input = stockContracts[preset].defaultInput;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
  });
  (
    [
      [12, true],
      [16, false],
    ] as const
  ).forEach(([length, shouldFit]) => {
    const nodes = input.nodes.map((node, index) => {
      return index === 0 ? { ...node, detail: "W".repeat(length) } : node;
    });
    const report = getStockRequestTextFitReport({
      request: { preset, input: { ...input, nodes } },
      theme,
    });
    assert.equal(report.ok, shouldFit, `${length} W characters`);
    if (!shouldFit) {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "nodes.0.detail" &&
            issue.reason === "word-overflow"
          );
        }),
      );
    }
  });
});

test("Classic chart and network width gates keep their authored Arial references under typography overrides", () => {
  const outerSource = _withThemePatch(
    "classic",
    _createGraphicTextPatch({
      body: { size: "12px" },
      label: { size: "12px" },
      figure: { family: "$atomic.fontFamily.courier" },
    }),
  );
  _getClassicWidthChecks().forEach(({ request, slotId }) => {
    const report = getRenderedTextFitReport({
      request,
      outerSource,
      frames: [0],
    });
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === slotId && issue.reason === "word-overflow";
      }),
      `${request.preset}/${slotId}: ${JSON.stringify(report.issues)}`,
    );
  });
});

function _getClassicWidthChecks(): ReadonlyArray<{
  request: StockRequest;
  slotId: string;
}> {
  const metric = stockContracts["metric-counter"].defaultInput;
  const network = stockContracts["network-graph"].defaultInput;
  const nodes = network.nodes.map((node, index) => {
    return index === 0 ? { ...node, label: "W".repeat(9) } : node;
  });
  return [
    {
      request: { preset: "network-graph", input: { ...network, nodes } },
      slotId: "nodes.0.label",
    },
    {
      request: {
        preset: "metric-counter",
        input: { ...metric, label: "W".repeat(33) },
      },
      slotId: "label",
    },
    {
      request: {
        preset: "metric-counter",
        input: { ...metric, value: 999999, unit: "WWW" },
      },
      slotId: "value",
    },
  ];
}

function _withThemePatch(
  themeId: (typeof THEME_IDS)[number],
  patch: VideoThemePatch,
) {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: { patches: [patch] },
  });
}

function _drawStock(
  request: StockRequest,
  source: ReturnType<typeof getScopedVideoThemeSource>,
  frame: number,
): string {
  return renderToStaticMarkup(
    <VideoThemeProvider source={source} element="none">
      <StockGraphic {...request} frame={frame} />
    </VideoThemeProvider>,
  );
}

const STRESSED_CLASSIC_PRESETS = [
  "metric-counter",
  "network-graph",
  "bar-race",
  "code-focus",
] as const;

function _getClassicStressPatches(): Array<[string, VideoThemePatch]> {
  const graphic = Object.fromEntries(
    Object.keys(classicTheme.other.video.semantic.text.graphic).map((role) => {
      return [role, { lineHeight: 3 }];
    }),
  );
  const fontSizes = Object.fromEntries(
    Object.entries(classicTheme.fontSizes).map(([step, size]) => {
      return [step, `${Math.round(Number.parseFloat(size) * 1.5)}px`];
    }),
  );
  return [
    ["tall lines", _createGraphicTextPatch(graphic)],
    ["large type", { fontSizes }],
  ];
}

function _createGraphicTextPatch(
  graphic: Readonly<Record<string, unknown>>,
): VideoThemePatch {
  return { other: { video: { semantic: { text: { graphic } } } } };
}

STRESSED_CLASSIC_PRESETS.forEach((preset) => {
  test(`Classic ${preset} admits its default under typography stress`, () => {
    const request = { preset };
    _getClassicStressPatches().forEach(([stress, patch]) => {
      const outerSource = _withThemePatch("classic", patch);
      const report = getRenderedTextFitReport({ request, outerSource });
      assert.doesNotThrow(() => {
        return _drawStock(request, outerSource, 150);
      }, stress);
      assert.equal(
        report.ok,
        true,
        `${stress}: ${JSON.stringify(report.issues)}`,
      );
    });
  });
});

function _oneBarRequest(): StockRequest {
  const input = stockContracts["bar-race"].defaultInput;
  return {
    preset: "bar-race",
    input: {
      ...input,
      bars: [{ ...input.bars[0], start: 100, end: 100, from: 0, to: 0 }],
      showLegend: false,
    },
  };
}

test("Classic Bar Race preserves unbudgeted animated values and raw SVG", () => {
  const request = _oneBarRequest();
  const outerSource = _withThemePatch("classic", {
    other: {
      video: {
        semantic: {
          motion: {
            reveal: { easing: [0.3, 2, 0.6, 2] },
            travel: { easing: [0.3, 2, 0.6, 2] },
          },
          text: { graphic: { code: { size: "200" } } },
        },
      },
    },
  });
  const markup = _drawStock(request, outerSource, 24);
  const value = markup.match(
    /<text\b[^>]*font-size="200"[^>]*>\d+<\/text>/u,
  )?.[0];
  assert.ok(value);
  assert.ok(Number(value.replace(/<[^>]+>/gu, "")) > 100);
  assert.doesNotMatch(value, /aria-label|data-text-slot/u);
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(report.layouts["bars.0.value"]?.slot.role.fontId, "courier");
});

test("curated Bar Race checks value positions between the default sample frames", () => {
  const request = _oneBarRequest();
  const outerSource = _withThemePatch("figtree-studio", {
    other: {
      video: {
        semantic: {
          motion: {
            easingProfile: "authored",
            tempo: 1,
            hero: 4,
            reveal: { easing: [1 / 3, 2, 2 / 3, 2] },
          },
        },
      },
    },
  });
  assert.throws(() => {
    return _drawStock(request, outerSource, 14);
  }, /bars\.0\.value: word-overflow/u);
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "bars.0.value" && reason === "word-overflow";
    }),
    JSON.stringify(report.issues),
  );
});

test("capability legend overflow fails preflight and direct drawing", () => {
  const preset = "capability-matrix";
  const input = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "minimum";
  })!.input;
  const request = {
    preset,
    input: {
      ...input,
      stateLabels: { ...input.stateLabels, unknown: "W".repeat(14) },
    },
  } as const;
  const graphicText = { data: { lineHeight: 4.2, letterSpacing: 0.18 } };
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [_createGraphicTextPatch(graphicText)],
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  _assertPublishedIssue(
    request,
    theme,
    "stateLabels.unknown",
    "height-overflow",
  );
  assert.throws(() => {
    return _drawStock(request, source, 150);
  }, /stateLabels\.unknown.*height-overflow/u);
});

function _assertPublishedIssue(
  request: StockRequest,
  theme: ReturnType<typeof VideoThemeSnapshots.fromLibrary>,
  slotId: string,
  reason: string,
): void {
  const report = getStockRequestTextFitReport({ request, theme });
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === slotId && issue.reason === reason;
    }),
    JSON.stringify(report.issues),
  );
}
