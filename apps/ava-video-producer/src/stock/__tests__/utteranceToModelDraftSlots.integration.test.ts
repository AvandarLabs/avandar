/** Utterance To Model Draft checked slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";

const preset = "utterance-to-model-draft";

test("utterance to model draft declares headings, sentence parts, draft slips, optional attributes, and review captions", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.source",
      "copy.example",
      "copy.draft",
      "sentenceParts.0",
      "sentenceParts.1",
      "sentenceParts.2",
      "sentenceParts.3",
      "draft.entities.0.copy",
      "draft.entities.0.role",
      "draft.entities.0.label",
      "draft.entities.1.copy",
      "draft.entities.1.role",
      "draft.entities.1.label",
      "draft.relationships.0.copy",
      "draft.relationships.0.role",
      "draft.relationships.0.label",
      "review.reviewerLabel",
      "review.note",
      "review.status",
    ],
  );
  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures.slots(preset, changedInput).map((slot) => {
    return slot.slotId;
  });
  assert.ok(changedIds.includes("sentenceParts.4"));
  assert.ok(changedIds.includes("draft.attributes.0.copy"));
  assert.ok(changedIds.includes("draft.attributes.0.role"));
  assert.ok(changedIds.includes("draft.attributes.0.label"));
  assert.equal(changedIds.length, 23);
});

test("utterance to model draft shipped fixtures pass Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 49, 65, 97, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    const expectedTextCount =
      3 +
      fixture.input.sentenceParts.length +
      (2 + 1 + fixture.input.draft.attributes.length) * 3 +
      3;
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 49, 65, 97, 150, 179].forEach((frame) => {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          expectedTextCount,
          `${fixture.id}/${font}/frame-${frame}`,
        );
      });
    });
  });
});
