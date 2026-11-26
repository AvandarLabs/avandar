/** Household Market Choice face, raw-role, envelope, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/HouseholdMarketChoice/HouseholdMarketChoice.schema";

const preset = "household-market-choice";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchValueRoleSize(
  font: string,
  sizeToken: string,
): VideoThemeSource {
  return fixtures.patchTheme({
    font,
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                value: {
                  family: "$atomic.fontFamily.selected",
                  size: sizeToken,
                  weight: "$atomic.fontWeight.regular",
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

test("household market admits JetBrains Mono and rejects Inter when product label hits its price", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    products: [
      { ...base.products[0], label: `${"W".repeat(22)}g` },
      ...base.products.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.2,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.2,
  });
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "products.0.label", "height-overflow") &&
      _hasIssue(failReport, "products.0.price", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /products\.0\.(label|price)/);
});

test("household market retains Classic unbounded tender value while generic rejects oversized tender digits", () => {
  const input = stockContracts[preset].defaultInput;
  const classicHuge = _patchValueRoleSize("arial", "$fontSizes.9xl");
  const interHuge = _patchValueRoleSize("inter", "$fontSizes.9xl");
  assert.equal(fixtures.report(preset, input, classicHuge).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicHuge, 150);
  });
  const failReport = fixtures.report(preset, input, interHuge);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "tender.total", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, interHuge, 150);
  }, /tender\.total/);
});

test("household market declares pre-payment and retained balance witnesses", () => {
  const defaultBalance = fixtures
    .slots(preset, stockContracts[preset].defaultInput, fixtures.theme())
    .find((slot) => {
      return slot.slotId === "balance.value";
    });
  assert.deepEqual(defaultBalance?.envelopeTexts, ["8", "3"]);

  const exactSpendInput = stockContracts[preset].fixtures[5].input;
  const exactBalance = fixtures
    .slots(preset, exactSpendInput, fixtures.theme())
    .find((slot) => {
      return slot.slotId === "balance.value";
    });
  assert.deepEqual(exactBalance?.envelopeTexts, ["27", "0"]);
});

test("household market enforces obstacle-free vertical clearance between remaining label and tender footer", () => {
  const base = stockContracts[preset].defaultInput;
  const clearanceInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      remaining: "WWWWWWWWW WWWWWWWWW WWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.2,
  });
  const passReport = fixtures.report(preset, clearanceInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearanceInput, compactSource, 150);
  });
  const failReport = fixtures.report(preset, clearanceInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.remaining", "height-overflow") &&
      _hasIssue(failReport, "labels.tender", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, clearanceInput, tallSource, 150);
  }, /labels\.remaining|labels\.tender/);
  const hiddenInput: Input = { ...clearanceInput, showRemainingBalance: false };
  assert.equal(fixtures.report(preset, hiddenInput, tallSource).ok, true);
});
