/** Mobile Clinic Relocation clearance, globe, vehicle, and clamp tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/MobileClinicRelocation/MobileClinicRelocation.schema";

const preset = "mobile-clinic-relocation";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 6,
    patch: {
      lineHeights: { selected: "6" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("mobile clinic relocation enforces obstacle-free text-to-text clearance between site labels", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedSites: Input = {
    ...base,
    view: "local-map",
    sites: [
      { ...base.sites[0], label: "WWWWWW WWWWWW WWWWWWg" },
      base.sites[1],
    ],
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const failingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
  });
  const passReport = fixtures.report(preset, wrappedSites, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedSites, failingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "sites.0.label", "height-overflow") &&
      _hasIssue(failReport, "sites.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedSites, failingSource, 150);
  }, /sites\.[01]\.label/);
});

test("mobile clinic relocation bounds site label below globe context and clinic caption below vehicle", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const globeSite = fixtures
    .slots(preset, { ...base, view: "globe-to-local" }, source)
    .find((slot) => {
      return slot.slotId === "sites.0.label";
    });
  assert.ok(globeSite?.availableBounds);
  assert.equal(globeSite.availableBounds.y, 171.5);

  const denseClinic = fixtures
    .slots(preset, stockContracts[preset].fixtures[2].input, source)
    .find((slot) => {
      return slot.slotId === "copy.clinic";
    });
  assert.ok(denseClinic?.availableBounds);
  assert.equal(denseClinic.availableBounds.y, 322.5);
});

test("mobile clinic relocation clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, denseInput, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
