/** Fraction Material Translation slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";

const preset = "fraction-material-translation";

test("fraction material translation declares lesson, learner, material, caption, and conditional notation slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "lessonLabel",
      "fractionNotation",
      "representations.0.learnerLabel",
      "representations.1.learnerLabel",
      "representations.2.learnerLabel",
      "representations.0.materialLabel",
      "representations.1.materialLabel",
      "representations.2.materialLabel",
      "representations.0.fractionNotation",
      "representations.1.fractionNotation",
      "representations.2.fractionNotation",
      "caption",
    ],
  );

  const hiddenInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, hiddenInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "lessonLabel",
      "representations.0.learnerLabel",
      "representations.1.learnerLabel",
      "representations.0.materialLabel",
      "representations.1.materialLabel",
      "caption",
    ],
  );
});

test("fraction material translation admits every shipped Latin fixture across Classic and curated faces", () => {
  const latinFixtures = stockContracts[preset].fixtures.filter((fixture) => {
    return fixture.id !== "dense";
  });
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
        [0, 60, 96, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

test("fraction material translation classifies the legacy-only CJK dense fixture honestly across faces", () => {
  const denseFixture = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  });
  assert.ok(denseFixture);
  assert.equal(
    fixtures.report(preset, denseFixture.input, fixtures.theme("arial")).ok,
    true,
  );
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const report = fixtures.report(
      preset,
      denseFixture.input,
      fixtures.theme(font),
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-sequence";
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
  });
});
