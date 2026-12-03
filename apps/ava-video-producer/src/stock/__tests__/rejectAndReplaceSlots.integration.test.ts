import assert from "node:assert/strict";
import test from "node:test";
/** Reject and Replace slot inventory and shipped fixture classification. */
import { prop, propNotEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";

const preset = "reject-and-replace";

test("reject and replace declares all seven criterion, decision, option, and rationale slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map(prop("slotId")),
    [
      "criterion",
      "decisionLabels.rejected",
      "rejected.label",
      "rejected.reason",
      "decisionLabels.selected",
      "replacement.label",
      "replacement.reason",
    ],
  );
});

test("reject and replace admits Latin fixtures across all faces and classifies CJK dense fixture as Classic-only", () => {
  const latinFixtures = stockContracts[preset].fixtures.filter(
    propNotEq("id", "dense"),
  );
  latinFixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 30, 60, 90, 108, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });

  const denseInput = stockContracts[preset].fixtures[2].input;
  const classicTheme = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, denseInput, classicTheme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, denseInput, classicTheme, 150);
  });
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, denseInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "criterion" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
  });
});
