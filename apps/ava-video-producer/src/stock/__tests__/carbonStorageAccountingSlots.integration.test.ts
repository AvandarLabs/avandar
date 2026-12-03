/** Carbon Storage Accounting slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CarbonStorageAccounting/CarbonStorageAccounting.schema";

const preset = "carbon-storage-accounting";

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("carbon storage declares net accounting slots only when showNetAccounting is enabled", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = _getSlotIds(defaultInput);
  assert.ok(
    defaultIds.includes("boundary.label") &&
      defaultIds.includes("capture.capturedTonnesCO2") &&
      defaultIds.includes("operatingEmissions.0.label") &&
      defaultIds.includes("copy.net") &&
      defaultIds.includes("net.retained") &&
      defaultIds.includes("net.subtractionMark") &&
      defaultIds.includes("net.equalsMark") &&
      defaultIds.includes("copy.accountingUnit") &&
      defaultIds.includes("copy.disclaimer"),
  );
  assert.equal(defaultIds.length, 27);

  const hiddenNetInput: Input = { ...defaultInput, showNetAccounting: false };
  const hiddenIds = _getSlotIds(hiddenNetInput);
  assert.equal(hiddenIds.includes("copy.net"), false);
  assert.equal(hiddenIds.includes("net.subtractionMark"), false);
  assert.equal(hiddenIds.includes("net.equalsMark"), false);
  assert.equal(hiddenIds.length, 20);
});

test("carbon storage classifies shipped fixtures honestly across Classic and curated faces", () => {
  const expectedFail: Readonly<Record<string, ReadonlySet<string>>> = {
    arial: new Set(),
    figtreeStudio: new Set(["dense", "fractionalNegative"]),
    inter: new Set(["dense", "fractionalNegative"]),
    jetbrainsMono: new Set(),
  };
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = !expectedFail[font].has(fixture.id);
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [24, 54, 84, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return (
                issue.slotId === "copy.net" &&
                issue.reason === "height-overflow"
              );
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});

test("carbon storage keeps net quantities and operators inside the U-bracket below net heading", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const retainedBounds = _getBounds(input, source, "net.retained");
  assert.ok(
    retainedBounds.x >= 536 &&
      retainedBounds.x + retainedBounds.width <= 658 &&
      retainedBounds.y + retainedBounds.height <= 549,
    `expected net.retained inside U-bracket left of minus, got ${JSON.stringify(retainedBounds)}`,
  );
  const minusBounds = _getBounds(input, source, "net.subtractionMark");
  assert.ok(
    minusBounds.y > 445 && minusBounds.y + minusBounds.height <= 549,
    `expected net.subtractionMark bounded below copy.net and above U-bracket, got ${JSON.stringify(minusBounds)}`,
  );
  const resultBounds = _getBounds(input, source, "net.result");
  assert.ok(
    resultBounds.x >= 802 &&
      resultBounds.x + resultBounds.width <= 924 &&
      resultBounds.y + resultBounds.height <= 549,
    `expected net.result inside U-bracket right of equals, got ${JSON.stringify(resultBounds)}`,
  );
});
