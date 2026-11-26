/** Household Market Choice slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";

const preset = "household-market-choice";

test("household market declares wrapped labels and raw numeric price, balance, total, and tender slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "scenarioCaption",
      "labels.shopper",
      "labels.retailer",
      "products.0.label",
      "products.1.label",
      "products.2.label",
      "labels.remaining",
      "labels.total",
      "labels.unit",
      "labels.tender",
      "products.0.price",
      "products.1.price",
      "products.2.price",
      "checkout.total",
      "balance.value",
      "tender.total",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = fixtures
    .slots(preset, minimumInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(!minimumIds.includes("labels.remaining"));
  assert.ok(!minimumIds.includes("balance.value"));
  assert.equal(minimumIds.length, 12);
  [fixtures.classic(), fixtures.theme("figtreeStudio")].forEach((source) => {
    const markup = fixtures.render(preset, minimumInput, source, 150);
    assert.doesNotMatch(markup, /data-balance=/);
  });
});

test("household market admits every shipped fixture across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 43, 80, 114, 126, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
