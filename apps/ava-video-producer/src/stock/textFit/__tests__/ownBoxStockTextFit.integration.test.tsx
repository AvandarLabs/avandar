import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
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
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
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
};

Object.entries(REJECTED_FIXTURES).forEach(([preset, rejected]) => {
  const contract = stockContracts[preset as StockPresetId];
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId} measures own text boxes`, () => {
      assert.equal(contract.textLayout, undefined);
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
        const expected = themeId === "classic" || !rejected.includes(id);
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
              return renderToStaticMarkup(
                <VideoThemeProvider source={source} element="none">
                  <StockGraphic {...request} frame={frame} />
                </VideoThemeProvider>,
              );
            });
          });
        }
      });
    });
  });
});

test("a parcel ordinal that exceeds its own box fails preflight and drawing", () => {
  const preset = "aid-cargo-mode-handoff";
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  const outerSource = getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { value: { size: "103" } } },
              },
            },
          },
        },
      ],
    },
  });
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
    return renderToStaticMarkup(
      <VideoThemeProvider source={outerSource} element="none">
        <StockGraphic {...request} frame={40} />
      </VideoThemeProvider>,
    );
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
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
  });
  const outerSource = getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds: [] }),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    body: { size: "12px" },
                    label: { size: "12px" },
                    figure: { family: "$atomic.fontFamily.courier" },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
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
