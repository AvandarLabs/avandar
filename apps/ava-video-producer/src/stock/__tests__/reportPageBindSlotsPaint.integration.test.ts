/** Report Page Bind checked paint, face matrix, and legacy guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getReportPageGeometryFromInputAndFrame } from "../presets/ReportPageBind/getReportPageGeometryFromInputAndFrame";
import {
  REPORT_UNIT_HALF_STROKE,
  createReportBounds,
  getReportPagePoseFromTheme,
  getReportThemeMetrics,
} from "../presets/ReportPageBind/ReportPageBindTextGeometry";
import { ReportPageNumber } from "../presets/ReportPageBind/ReportPageCopy/ReportPageNumber";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ReportPageBind/ReportPageBind.schema";

const preset = "report-page-bind";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _getSlotPose(
  slot: TextSlot,
  headerX: number,
): Readonly<{ x: number; y: number }> | undefined {
  if (slot.slotId === "reportTitle" || slot.slotId === "byline") {
    return { x: headerX, y: slot.y };
  }
  if (slot.slotId === "formatLabel") {
    return { x: headerX + 768, y: slot.y };
  }
  if (slot.slotId.endsWith(".heading")) {
    return { x: 20, y: 22 };
  }
  if (slot.slotId.endsWith(".body")) {
    return { x: 20, y: 54 };
  }
  if (slot.slotId.endsWith(".pageNumber")) {
    return { x: -4, y: 112 };
  }
  return undefined;
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const headerPose = getReportPageGeometryFromInputAndFrame({
    input,
    frame,
    index: 0,
    motion,
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getSlotPose(slot, headerPose.x),
    );
  });
}

test("report page bind painted SVG spans match preflight across stack and spread motion poses", () => {
  const stackInput = {
    ...stockContracts[preset].defaultInput,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const stackSource = fixtures.theme("figtreeStudio");
  const stackReport = fixtures.report(preset, stackInput, stackSource);
  assert.equal(stackReport.ok, true, JSON.stringify(stackReport.issues));
  [60, 114, 150].forEach((frame) => {
    _assertPaintedFrame(stackInput, stackSource, frame);
  });

  const spreadInput = {
    ...stockContracts[preset].fixtures[3].input,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const spreadSource = fixtures.theme("inter");
  const spreadReport = fixtures.report(preset, spreadInput, spreadSource);
  assert.equal(spreadReport.ok, true, JSON.stringify(spreadReport.issues));
  [60, 114, 150].forEach((frame) => {
    _assertPaintedFrame(spreadInput, spreadSource, frame);
  });
});

test("report page bind admits and paints all twelve primary face and weight instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    formatLabel: " ",
    showPageNumbers: false,
  };
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = _patchSemantic(
        { text: { graphic: { data: { weight } } } },
        font,
      );
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("report page bind retains Classic unbounded page numbers while rejecting generic overflow and missing glyphs", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const oversizedClassic = _patchSemantic(
    { text: { graphic: { data: { size: 40 } } } },
    "arial",
  );
  assert.equal(
    fixtures.report(preset, defaultInput, oversizedClassic).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, oversizedClassic, 150);
  });

  const oversizedGeneric = _patchSemantic(
    {
      stroke: { hairline: 0.2, emphasis: 0.2, scale: 0.5 },
      text: { graphic: { data: { size: 40 } } },
    },
    "inter",
  );
  const genericReport = fixtures.report(preset, defaultInput, oversizedGeneric);
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return (
        issue.slotId === "sections.0.pageNumber" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, oversizedGeneric, 150);
  }, /sections\.0\.pageNumber|formatLabel/);

  const missingGlyph = {
    ...defaultInput,
    reportTitle: "Fictional supply brief 界",
    formatLabel: " ",
    showPageNumbers: false,
  };
  const missingReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(missingReport.ok, false);
  assert.ok(
    missingReport.issues.some((issue) => {
      return (
        issue.slotId === "reportTitle" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(missingReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      missingGlyph,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});

function _getFittingPageNumber(
  font: string,
  semantic: Record<string, unknown>,
) {
  const defaultInput = stockContracts[preset].defaultInput;
  const source = _patchSemantic(semantic, font);
  const theme = makeResolvedVideoThemeFromSource(source);
  const settled = getReportPagePoseFromTheme(defaultInput, theme, 0, 179);
  const metrics = getReportThemeMetrics(theme);
  const declared = fixtures
    .slots(preset, defaultInput, source)
    .find((candidate): candidate is SingleLineTextSlot => {
      return (
        candidate.slotId === "sections.0.pageNumber" &&
        candidate.policy === "single-line"
      );
    });
  assert.ok(declared, `${font}: expected sections.0.pageNumber slot`);
  const availableBounds = createReportBounds({
    left: settled.x - 16 + REPORT_UNIT_HALF_STROKE,
    top: settled.y - 8 + REPORT_UNIT_HALF_STROKE,
    right: settled.x - metrics.barHalf,
    bottom: settled.y - 8 + 136 - REPORT_UNIT_HALF_STROKE,
  });
  const fittingSlot: SingleLineTextSlot = {
    ...declared,
    width: availableBounds.width,
    availableBounds,
  };
  return { source, fittingSlot };
}

test("report page bind paints checked generic page numbers with accessible label across primary faces", () => {
  fixtures.validateDocument({
    atomic: { strokeWidth: { narrow: 0.2 }, size: { pageNumber: 11 } },
    semantic: {
      stroke: {
        hairline: "$atomic.strokeWidth.narrow",
        emphasis: "$atomic.strokeWidth.narrow",
      },
    },
  });
  const semantic = {
    stroke: { hairline: 0.2, emphasis: 0.2, scale: 0.5 },
    text: { graphic: { data: { size: 11 } } },
  };
  PRIMARY_FONTS.forEach((font) => {
    const { source, fittingSlot } = _getFittingPageNumber(font, semantic);
    const measured = getStockTextLayoutFromSlot(fittingSlot);
    assert.equal(
      measured.ok,
      true,
      `${font}: ${measured.ok ? "" : JSON.stringify(measured.issues)}`,
    );
    assert.equal(measured.value.profile, "generic");
    const markup = renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(StockTextSlotsContext.Provider, {
          value: [fittingSlot],
          children: createElement(
            "svg",
            null,
            createElement(ReportPageNumber, {
              index: 0,
              margins: 1,
              accent: "#2563eb",
            }),
          ),
        }),
      }),
    );
    assertGeospatialSlotPaint(measured.value, markup, { x: -4, y: 112 });
    assert.match(markup, /data-page-number="1"/);
    assert.match(markup, /data-text-slot="sections\.0\.pageNumber"/);
    assert.match(markup, /aria-label="1"/);
  });
});
