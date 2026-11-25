/** Scope Aperture checked slot inventory and fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";

const preset = "scope-aperture";

test("scope aperture declares heading, question, inside, outside, and every topic slot", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "broadTopic",
      "focusedQuestion",
      "insideLabel",
      "outsideLabel",
      "topics.0.label",
      "topics.1.label",
      "topics.2.label",
      "topics.3.label",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.equal(
    fixtures.slots(preset, minimumInput, fixtures.theme()).length,
    7,
  );
});

test("scope aperture classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 12, 36, 84, 96, 108, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
      if (fixture.id === "changed" && font === "jetbrainsMono") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "focusedQuestion" &&
              issue.reason === "height-overflow"
            );
          }) &&
            report.issues.some((issue) => {
              return (
                issue.slotId === "topics.1.label" &&
                issue.reason === "height-overflow"
              );
            }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.ok(
        fixtures.render(preset, fixture.input, source, 150).includes("<text"),
      );
    });
  });
});
