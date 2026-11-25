/** Equal Count Unequal Volume checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";

const preset = "equal-count-unequal-volume";

test("equal count unequal volume declares header, group, scale, conditional item size, and total slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultIds = fixtures
    .slots(preset, defaultInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.deepEqual(defaultIds, [
    "copy.count",
    "copy.size",
    "itemKind",
    "measure.basisLabel",
    "copy.proxyNote",
    "copy.example",
    "groups.0.label",
    "groups.0.count",
    "groups.0.scaleMin",
    "groups.0.scaleMax",
    "groups.0.items.0.label",
    "groups.0.items.0.size",
    "groups.0.items.1.label",
    "groups.0.items.1.size",
    "groups.0.items.2.label",
    "groups.0.items.2.size",
    "groups.0.totalLabel",
    "groups.0.totalValue",
    "groups.1.label",
    "groups.1.count",
    "groups.1.scaleMin",
    "groups.1.scaleMax",
    "groups.1.items.0.label",
    "groups.1.items.0.size",
    "groups.1.items.1.label",
    "groups.1.items.1.size",
    "groups.1.items.2.label",
    "groups.1.items.2.size",
    "groups.1.totalLabel",
    "groups.1.totalValue",
  ]);

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map((slot) => {
      return slot.slotId;
    });
  assert.ok(
    !changedIds.some((id) => {
      return id.includes(".items.") && id.endsWith(".size");
    }),
    "showItemSizes: false omits per-item size slots",
  );
  assert.equal(changedIds.length, 24);
});

test("equal count unequal volume evaluates shipped fixtures honestly across Classic and curated faces", () => {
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
        [0, 24, 60, 111, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
