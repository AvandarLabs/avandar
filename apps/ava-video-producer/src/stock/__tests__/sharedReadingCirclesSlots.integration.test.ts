/** Shared Reading Circles slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";

const preset = "shared-reading-circles";

test("shared reading circles declares heading, count, book, reader, roster, and caption slots", () => {
  const hiddenCountsInput = stockContracts[preset].fixtures[1].input;
  assert.deepEqual(
    fixtures.slots(preset, hiddenCountsInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.books",
      "labels.class",
      "labels.readers",
      "readingGroups.0.bookKey",
      "readingGroups.0.number",
      "readingGroups.0.bookLabel",
      "readingGroups.0.pageLabel",
      "learners.0.badge",
      "learners.0.number",
      "learners.0.label",
      "learners.1.badge",
      "learners.1.number",
      "learners.1.label",
      "caption",
    ],
  );

  const defaultSlotIds = new Set(
    fixtures
      .slots(preset, stockContracts[preset].defaultInput, fixtures.theme())
      .map((slot) => {
        return slot.slotId;
      }),
  );
  assert.equal(defaultSlotIds.has("counts.books"), true);
  assert.equal(defaultSlotIds.has("counts.learners"), true);
  assert.equal(defaultSlotIds.has("readingGroups.0.groupCount"), true);
  assert.equal(defaultSlotIds.has("readingGroups.1.groupCount"), true);
});

test("shared reading circles admits every shipped Latin fixture across Classic and curated faces", () => {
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
        [0, 60, 108, 124, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});

test("shared reading circles classifies the legacy-only CJK dense fixture honestly across faces", () => {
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
