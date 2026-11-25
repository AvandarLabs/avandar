/** Wide Table To Observations slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";

const preset = "wide-table-to-observations";

test("wide table to observations declares captions, headings, source guides, and strip slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "copy.source",
      "copy.result",
      "headings.subject",
      "headings.measure",
      "headings.value",
      "headings.unit",
      "ledger.omitted",
      "source.measures.0.label",
      "source.measures.0.unit",
      "source.measures.1.label",
      "source.measures.1.unit",
      "source.subjects.0.label",
      "source.subjects.1.label",
      "strips.0.0.guide",
      "strips.0.0.subject",
      "strips.0.0.value",
      "strips.0.0.measure",
      "strips.0.0.unit",
      "strips.1.0.guide",
      "strips.1.0.subject",
      "strips.1.0.value",
      "strips.1.0.measure",
      "strips.1.0.unit",
      "strips.0.1.guide",
      "strips.0.1.subject",
      "strips.0.1.value",
      "strips.0.1.measure",
      "strips.0.1.unit",
      "strips.1.1.guide",
      "strips.1.1.subject",
      "strips.1.1.value",
      "strips.1.1.measure",
      "strips.1.1.unit",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  assert.equal(
    fixtures.slots(preset, minimumInput, fixtures.theme()).some((slot) => {
      return slot.slotId.endsWith(".guide");
    }),
    false,
  );
});

test("wide table to observations classifies shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        if (font === "arial") {
          assert.equal(
            report.ok,
            true,
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
          [0, 36, 75, 105, 150, 179].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
          return;
        }
        assert.equal(report.ok, false);
        const expectedSlot =
          fixture.id === "minimum"
            ? "strips.0.0.subject"
            : "source.measures.0.unit";
        assert.ok(
          report.issues.some((issue) => {
            return issue.slotId === expectedSlot;
          }),
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
      },
    );
  });
});
