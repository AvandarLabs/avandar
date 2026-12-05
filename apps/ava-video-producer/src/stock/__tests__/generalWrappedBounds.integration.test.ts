import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getChartSource } from "./chartSlots.fixtures";
import { getGeneralSlots, renderGeneral } from "./generalWrappedSlots.fixtures";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

function _getAttributionHeadingSource(font: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { lineHeight: 3.7 } } } },
            },
          },
        },
      ],
    },
  });
}

test("attribution heading ink clears the actor circle's native half-pixel outline", () => {
  const original = stockContracts["actor-attribution-split"].defaultInput;
  const input = {
    ...original,
    copy: { ...original.copy, individual: "W".repeat(48) },
  };
  ["arial", "figtreeStudio"].forEach((font) => {
    const source = _getAttributionHeadingSource(font);
    const report = getTextFitReportFromContent({
      item: "actor-attribution-split",
      revision: 0,
      slots: getGeneralSlots("actor-attribution-split", input, font, source),
    });
    if (font === "arial") {
      assert.equal(report.ok, true);
      assert.doesNotThrow(() => {
        return renderGeneral(
          "actor-attribution-split",
          font,
          150,
          input,
          source,
        );
      });
    } else {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "copy.individual" &&
            issue.reason === "height-overflow"
          );
        }),
      );
      assert.throws(() => {
        return renderGeneral(
          "actor-attribution-split",
          font,
          150,
          input,
          source,
        );
      }, /copy.individual/);
    }
  });
});

function _getArgumentTheme(
  themeId: "classic" | "figtree-studio",
  patch: VideoThemePatch,
) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}

function _renderArgument(
  request: StockRequest,
  theme: ReturnType<typeof _getArgumentTheme>,
  frame: number,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

function _longConclusion(lineHeight: number) {
  const preset = "argument-bridge";
  const request = {
    preset,
    input: {
      ...stockContracts[preset].defaultInput,
      conclusion: "W".repeat(64),
    },
  } satisfies StockRequest;
  const theme = _getArgumentTheme("figtree-studio", {
    other: {
      video: { semantic: { text: { graphic: { data: { lineHeight } } } } },
    },
  });
  return { request, theme };
}

test("Argument Bridge refuses to draw a conclusion that falls below the canvas", () => {
  const { request, theme } = _longConclusion(20);
  const report = getStockRequestTextFitReport({ request, theme });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "conclusion" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _renderArgument(request, theme, 150);
  }, /conclusion: height-overflow/u);
});

test("Argument Bridge checks the conclusion at its translated position", () => {
  const { request, theme } = _longConclusion(18);
  assert.doesNotThrow(() => {
    return _renderArgument(request, theme, 150);
  });
  const report = getRenderedTextFitReport({ request, theme, frames: [85] });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "conclusion" && reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _renderArgument(request, theme, 85);
  }, /conclusion: height-overflow/u);
});

test("Argument Bridge checks the lower line of a premise against the rounded strip", () => {
  const preset = "argument-bridge";
  const input = stockContracts[preset].defaultInput;
  const request = {
    preset,
    input: {
      ...input,
      premises: input.premises.map((premise) => {
        return { ...premise, text: `${"W".repeat(20)} ${"W".repeat(20)}` };
      }),
    },
  } satisfies StockRequest;
  const patch = {
    other: {
      video: {
        semantic: {
          corner: { cell: 9999 },
          text: { graphic: { data: { lineHeight: 7.5 } } },
        },
      },
    },
  };
  const theme = _getArgumentTheme("figtree-studio", patch);
  const atRest = getRenderedTextFitReport({ request, theme, frames: [150] });
  assert.ok(
    atRest.issues.some(({ slotId, field }) => {
      return slotId === "premises.0.text" && field === "availableBounds";
    }),
    JSON.stringify(atRest.issues),
  );
  assert.throws(() => {
    return _renderArgument(request, theme, 150);
  }, /premises\.0\.text: (word|height)-overflow/u);
  const classic = _getArgumentTheme("classic", patch);
  const markup = _renderArgument(request, classic, 150);
  assert.match(markup, /rx="9999"/u);
  assert.match(markup, /dy="105"/u);
});
