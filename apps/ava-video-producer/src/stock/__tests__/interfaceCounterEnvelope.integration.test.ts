import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StatusTaskSummary } from "../graphics-interface/StatusCycle/StatusTaskSummary";
import { stockContracts } from "../registry/stockContracts";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getTextFitInsideOwnBounds } from "../textFit/getTextFitInsideOwnBounds";
import { getInterfaceSource, renderInterface } from "./interfaceSlots.fixtures";
import type { TextBounds } from "../../textMetrics/textMetrics.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

type CounterPreset = "dot-matrix" | "status-cycle";

function _getCounterSource({
  font,
  tracking,
}: Readonly<{ font: string; tracking: number }>): VideoThemeSource {
  const text = { letterSpacing: tracking, figures: "tabular-nums" };
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  reveal: { easing: [0.3, -1, 0.6, 2] },
                  travel: { easing: [0.3, -1, 0.6, 2] },
                },
                text: { graphic: { figure: text, footnote: text } },
              },
            },
          },
        },
      ],
    },
  });
}

function _getCounterChunks({
  request,
  source,
  frame,
}: Readonly<{
  request: StockRequest;
  source: VideoThemeSource;
  frame: number;
}>): SingleLineTextSlot[] {
  const chunks: SingleLineTextSlot[] = [];
  const slotId = request.preset === "dot-matrix" ? "selectedCount" : "progress";
  getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [frame],
    onSlot: (slot) => {
      if (
        slot.policy === "single-line" &&
        slot.slotId === slotId &&
        slot.envelopeTexts
      ) {
        chunks.push(slot);
      }
    },
  });
  return chunks;
}

function _unionBounds(bounds: readonly TextBounds[]): TextBounds {
  const xMin = Math.min(
    ...bounds.map((bound) => {
      return bound.xMin;
    }),
  );
  const xMax = Math.max(
    ...bounds.map((bound) => {
      return bound.xMax;
    }),
  );
  const yMin = Math.min(
    ...bounds.map((bound) => {
      return bound.yMin;
    }),
  );
  const yMax = Math.max(
    ...bounds.map((bound) => {
      return bound.yMax;
    }),
  );
  return { xMin, xMax, yMin, yMax, width: xMax - xMin, height: yMax - yMin };
}

function _assertChunkBounds({
  envelopeTexts,
  ...slot
}: SingleLineTextSlot): void {
  assert.ok(envelopeTexts && envelopeTexts.length <= 64);
  const witnessSlot = {
    ...slot,
    x: 480,
    width: 960,
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
  };
  const actual = getTextFitInsideOwnBounds({
    ...witnessSlot,
    text: envelopeTexts[0]!,
    envelopeTexts,
  });
  assert.ok(
    actual.ok && actual.value.profile === "generic" && actual.value.envelope,
  );
  const layoutBounds: TextBounds[] = [];
  const inkBounds: TextBounds[] = [];
  envelopeTexts.forEach((text) => {
    const individual = getTextFitInsideOwnBounds({ ...witnessSlot, text });
    assert.ok(individual.ok && individual.value.profile === "generic");
    layoutBounds.push(individual.value.layout.bounds);
    const ink = individual.value.layout.inkBounds;
    assert.ok(ink);
    inkBounds.push(ink);
  });
  assert.deepEqual(actual.value.envelope.bounds, _unionBounds(layoutBounds));
  assert.deepEqual(actual.value.envelope.inkBounds, _unionBounds(inkBounds));
}

function _assertPaintedCounter({
  preset,
  source,
}: Readonly<{ preset: CounterPreset; source: VideoThemeSource }>): void {
  const { minimum, maximum } =
    preset === "dot-matrix"
      ? // The count follows the filled dots, so no curve takes it out of range.
        { minimum: 0, maximum: 64 }
      : { minimum: 0, maximum: 100 };
  const count = maximum - minimum + 1;
  const unit = preset === "dot-matrix" ? "" : "%";
  const chunks = _getCounterChunks({ request: { preset }, source, frame: 85 });
  assert.equal(chunks.length, Math.ceil(count / 64));
  assert.deepEqual(
    chunks.flatMap(({ envelopeTexts }) => {
      return envelopeTexts ?? [];
    }),
    Array.from({ length: count }, (_, index) => {
      return String(minimum + index) + unit;
    }),
  );
  chunks.forEach((slot) => {
    assert.equal(slot.anchor, preset === "dot-matrix" ? undefined : "end");
    _assertChunkBounds(slot);
  });
}

["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
  test(
    font + " paints exhaustive counter chunks for signed themed states",
    () => {
      [-0.2, 0, 0.1].forEach((tracking) => {
        const source = _getCounterSource({ font, tracking });
        _assertPaintedCounter({ preset: "dot-matrix", source });
        _assertPaintedCounter({ preset: "status-cycle", source });
      });
    },
  );
});

test("status counter layout and ink extents follow a centered anchor", () => {
  const source = _getCounterSource({ font: "jetbrainsMono", tracking: 0.1 });
  const [chunk] = _getCounterChunks({
    request: { preset: "status-cycle" },
    source,
    frame: 85,
  });
  assert.ok(chunk);
  _assertChunkBounds({ ...chunk, anchor: "middle" });
});

test("status travel overshoot clamps to 99 while processing", () => {
  const source = getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: { travel: { easing: [0.3, 2, 0.6, 2] } },
              },
            },
          },
        },
      ],
    },
  });
  const request = { preset: "status-cycle" } as const;
  const report = getRenderedTextFitReport({ request, outerSource: source });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = renderInterface(request, source, 85);
  const percent = Number(markup.match(/aria-label="(\d+)%"/)?.[1]);
  assert.equal(percent, 99);
});

test("a later-only Dot Matrix counter witness refuses publication and early drawing", () => {
  const basic = stockContracts["dot-matrix"].defaultInput;
  const request = {
    preset: "dot-matrix",
    input: { ...basic, groups: [{ label: "A", value: 100, selected: true }] },
  } as const satisfies StockRequest;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "inter-studio",
    patches: [
      { fontSizes: { "79": "145px" } },
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  figure: { figures: "tabular-nums" },
                },
              },
            },
          },
        },
      },
    ],
  });
  const overrideIds = [request.preset];
  const source = VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds });
  const [first, later] = _getCounterChunks({ request, source, frame: 0 });
  assert.ok(first && later);
  assert.equal(getTextFitInsideOwnBounds(first).ok, true);
  assert.equal(getTextFitInsideOwnBounds(later).ok, false);
  assert.equal(later.envelopeTexts?.at(-1), "100");
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.ok(
    report.issues.some(({ field, slotId, reason }) => {
      return (
        field === "input.groups" &&
        slotId === "selectedCount" &&
        reason === "word-overflow"
      );
    }),
  );
  assert.throws(() => {
    return renderInterface(request, source, 0);
  }, /dot-matrix\/selectedCount: word-overflow/);
});

test("a later-only Status Cycle percent reports its authored states and refuses early summary drawing", () => {
  const request = { preset: "status-cycle" } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "inter-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  footnote: { size: 240, figures: "tabular-nums" },
                },
              },
            },
          },
        },
      },
    ],
  });
  const overrideIds = [request.preset];
  const source = VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds });
  const [first, later] = _getCounterChunks({ request, source, frame: 0 });
  assert.ok(first && later);
  assert.equal(getTextFitInsideOwnBounds(first).ok, true);
  assert.equal(getTextFitInsideOwnBounds(later).ok, false);
  assert.equal(later.envelopeTexts?.at(-1), "100%");
  const report = getStockRequestTextFitReport({ request, theme, overrideIds });
  assert.ok(
    report.issues.some(({ field, slotId, reason }) => {
      return (
        field === "input.states" &&
        slotId === "progress" &&
        reason === "word-overflow"
      );
    }),
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(StatusTaskSummary, {
          percent: 0,
          accent: "#000",
          showProgress: true,
        }),
      }),
    );
  }, /status-cycle\/progress: word-overflow/);
});
