/** Pooled Donor Allocation slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const preset = "pooled-donor-allocation";

function _getSlotIds(input: unknown, source?: VideoThemeSource): string[] {
  return fixtures
    .slots(preset, input, source ?? fixtures.theme())
    .map(prop("slotId"));
}

function _patchZeroStagger(font = "figtreeStudio"): VideoThemeSource {
  return fixtures.patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: { multiplier: { zero: 0 } },
          semantic: { motion: { staggerScale: "$atomic.multiplier.zero" } },
        },
      },
    },
  });
}

test("pooled donor allocation declares caption, donor, conditional total, envelope, and token slots", () => {
  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(_getSlotIds(minimumInput), [
    "scenarioCaption",
    "labels.pool",
    "labels.remaining",
    "labels.unit",
    "labels.allocated",
    "labels.coordinator",
    "labels.earmarked",
    "labels.flexible",
    "contributions.0.donorLabel",
    "contributions.1.donorLabel",
    "pool.remaining",
    "requests.0.ordinal",
    "requests.0.label",
    "requests.0.allocatedCredits",
    "requests.1.ordinal",
    "requests.1.label",
    "requests.1.allocatedCredits",
    "tokens.0.0.mark",
    "tokens.0.0.ordinal",
    "tokens.1.0.mark",
  ]);
  const hiddenIds = _getSlotIds({
    ...minimumInput,
    showAllocationTotals: false,
  });
  assert.ok(!hiddenIds.includes("pool.remaining"));
  assert.ok(!hiddenIds.includes("requests.0.allocatedCredits"));
  assert.ok(!hiddenIds.includes("requests.1.allocatedCredits"));
  const hiddenTotals = { ...minimumInput, showAllocationTotals: false };
  [fixtures.classic(), _patchZeroStagger()].forEach((source) => {
    const markup = fixtures.render(preset, hiddenTotals, source, 150);
    assert.doesNotMatch(markup, /data-pool-balance=/);
    assert.doesNotMatch(markup, /data-allocation-total=/);
  });
});

test("pooled donor allocation classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.classic();
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 72, 120, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        false,
        `${fixture.id}/${font} scoop hits ordinal`,
      );
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "requests.0.ordinal" &&
            issue.reason === "height-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      if (fixture.id === "minimum") {
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        }, /requests\.0\.ordinal/);
        const cleared = fixtures.report(
          preset,
          fixture.input,
          _patchZeroStagger(font),
        );
        assert.equal(cleared.ok, true, JSON.stringify(cleared.issues));
      }
    });
  });
});
