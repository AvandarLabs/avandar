/** Dashboard Slot Assembly slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";

const preset = "dashboard-slot-assembly";

test("dashboard slot assembly declares board title, optional scope label, and every widget title and line", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "boardTitle",
      "scopeLabel",
      "widgets.0.title",
      "widgets.0.lines.0",
      "widgets.1.title",
      "widgets.1.lines.0",
      "widgets.1.lines.1",
      "widgets.1.lines.2",
      "widgets.2.title",
      "widgets.2.lines.0",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, minimumInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "boardTitle",
      "widgets.0.title",
      "widgets.0.lines.0",
      "widgets.1.title",
      "widgets.1.lines.0",
    ],
  );
});

test("dashboard slot assembly classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 52, 80, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "default" || fixture.id === "minimum") {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 52, 80, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
        return;
      }
      assert.equal(report.ok, false, `${fixture.id}/${font} must report fit`);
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
        return fixtures.render(preset, fixture.input, source, 52);
      });
    });
  });
});
