/** Disclosure Aperture slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";

const preset = "disclosure-aperture";

const LEGEND_SLOT_IDS = [
  "copy.boundary",
  "copy.source",
  "copy.destination",
  "copy.retain",
  "copy.share",
  "copy.example",
];

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("disclosure aperture declares captions, originals, and mounted outbound copies only when labels are shown", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    ...LEGEND_SLOT_IDS,
    "fields.0.label",
    "fields.0.value",
    "fields.1.label",
    "fields.1.value",
    "fields.2.label",
    "fields.2.value",
    "copies.0.label",
    "copies.0.value",
    "copies.2.label",
    "copies.2.value",
  ]);
  assert.deepEqual(_getSlotIds({ ...defaultInput, showLabels: false }), []);
  assert.deepEqual(_getSlotIds(stockContracts[preset].fixtures[1].input), [
    ...LEGEND_SLOT_IDS,
    "fields.0.label",
    "fields.0.value",
  ]);
});

test("disclosure aperture omits outbound copy slots whose crossing start exceeds frame 179", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const slowStaggerSource = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            multiplier: { triple: 3 },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.slow",
              staggerScale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
  const slotIds = fixtures
    .slots(preset, denseInput, slowStaggerSource)
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(slotIds.includes("copies.3.label"));
  assert.ok(!slotIds.includes("copies.4.label"));
  assert.ok(!slotIds.includes("copies.4.value"));
});

test("disclosure aperture classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 48, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "minimum") {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        return;
      }
      assert.equal(report.ok, false, `${fixture.id}/${font} must reject`);
      assert.ok(
        report.issues.every((issue) => {
          return (
            issue.reason === "word-overflow" ||
            issue.reason === "height-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 48);
      });
    });
  });
});
