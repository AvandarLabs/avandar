/** Classic unbounded rawText admission vs generic geometry rejection. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";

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

function _makeLargeRoleTheme(
  fontId?: "figtreeStudio" | "inter",
): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(
    VideoThemeSnapshots.toSource({
      snapshot: {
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
      },
      overrideIds: [],
    }),
  );
}

const REPRESENTATIVE_GENERIC_PRESETS = [
  "schema-mapping",
  "packet-stream",
  "scan-lines",
] as const;

test("all declared stock contracts accept large valid legacy role edits in Classic", () => {
  const classicLarge = _makeLargeRoleTheme();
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
  const genericLarge = _makeLargeRoleTheme("inter");
  REPRESENTATIVE_GENERIC_PRESETS.forEach((id) => {
    const capability = stockContracts[id].textLayout;
    assert.ok(capability, `${id} must declare textLayout`);
    const slots = capability.getSlots({
      input: stockContracts[id].defaultInput,
      theme: genericLarge,
      canvas: { width: 960, height: 600 },
    });
    const report = getTextFitReportFromContent({
      item: id,
      revision: 1,
      slots,
    });
    assert.equal(report.ok, false, `${id} must reject oversized generic roles`);
  });
});
