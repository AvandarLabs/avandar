/** Classic unbounded rawText admission vs generic geometry rejection. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockRequest } from "../contracts/StockContract.types";

const GRAPHIC_ROLES = [
  "eyebrow",
  "pill",
  "footnote",
  "lineNumber",
  "code",
  "field",
  "meta",
  "title",
  "body",
  "figure",
  "choice",
  "data",
  "detail",
  "note",
  "secondary",
] as const;

function _createGraphicRoleOverrides(
  fontId?: "figtreeStudio" | "inter",
): Record<string, Record<string, unknown>> {
  return Object.fromEntries(
    GRAPHIC_ROLES.map((role) => {
      return [
        role,
        {
          ...(fontId ? { family: "$atomic.fontFamily.face" } : {}),
          size: 120,
          weight: "700",
          letterSpacing: 0.2,
          lineHeight: 1.5,
        },
      ];
    }),
  );
}

function _makeLargeRoleSnapshot(
  fontId?: "figtreeStudio" | "inter",
): VideoThemeSnapshot {
  return {
    themeId: `large-role-${fontId ?? "classic"}`,
    patches: [],
    documents: [
      {
        schemaVersion: 1,
        id: `large-role-${fontId ?? "classic"}`,
        label: "Large role test",
        extends: "classic",
        other: {
          video: {
            ...(fontId ? { atomic: { fontFamily: { face: fontId } } } : {}),
            semantic: {
              text: { graphic: _createGraphicRoleOverrides(fontId) },
            },
          },
        },
      },
    ],
  };
}

const REPRESENTATIVE_GENERIC_PRESETS = [
  "schema-mapping",
  "packet-stream",
  "scan-lines",
] as const;

test("all declared stock contracts accept large valid legacy role edits in Classic", () => {
  const classicLarge = VideoThemeSnapshots.toResolvedTheme({
    snapshot: _makeLargeRoleSnapshot(),
    overrideIds: [],
  });
  const classicFailures: string[] = [];
  Object.entries(stockContracts).forEach(([id, contract]) => {
    if (!contract.textLayout) {
      assert.ok("renderTextFit" in contract && contract.renderTextFit);
      return;
    }
    const slots = contract.textLayout.getSlots({
      input: contract.defaultInput,
      theme: classicLarge,
      canvas: { width: 960, height: 600 },
    });
    const report = getTextFitReportFromContent({
      item: id,
      revision: 1,
      slots,
    });
    if (!report.ok) {
      const details = report.issues
        .map((issue) => {
          return `${issue.slotId}:${issue.reason}`;
        })
        .join(", ");
      classicFailures.push(`${id}: ${details}`);
    }
  });
  assert.deepEqual(classicFailures, []);
});

test("generic mode rejects the same oversized role edits across representative presets", () => {
  const theme = _makeLargeRoleSnapshot("inter");
  REPRESENTATIVE_GENERIC_PRESETS.forEach((id) => {
    const report = getStockRequestTextFitReport({
      theme,
      request: { preset: id, schemaVersion: 1 },
    });
    assert.equal(report.ok, false, `${id} must reject oversized generic roles`);
  });
});

Object.entries(stockContracts)
  .filter(([, contract]) => {
    return "renderTextFit" in contract && contract.renderTextFit;
  })
  .forEach(([presetId]) => {
    const request = { preset: presetId } as StockRequest;
    const { preset } = request;
    test(preset + " admits and paints large Classic role edits", () => {
      const theme = _makeLargeRoleSnapshot();
      const overrideIds = [preset];
      const source = VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds,
      });
      const report = getStockRequestTextFitReport({
        theme,
        overrideIds,
        request,
      });
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source,
          element: "none",
          children: createElement(StockGraphic, { ...request, frame: 120 }),
        }),
      );
      assert.match(markup, /<text/);
    });
  });
