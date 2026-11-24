/** Cache Reuse checked text slot inventory and fixture checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";

const preset = "cache-reuse";

test("cache reuse declares captions, requester, cache, stored entry, origin, and response slots across toggles", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "request.label",
      "pathLabels.miss",
      "pathLabels.store",
      "pathLabels.hit",
      "systemLabels.requester",
      "request.key.requester",
      "systemLabels.cache",
      "request.key.stored",
      "result.label.stored",
      "result.value.stored",
      "systemLabels.origin",
      "result.label.origin",
      "result.value.origin",
      "result.label.response",
      "result.value.response",
    ],
  );
  const minimalToggles = {
    ...input,
    showStoredValue: false,
    showPathLabels: false,
  };
  assert.deepEqual(
    fixtures.slots(preset, minimalToggles).map((slot) => {
      return slot.slotId;
    }),
    [
      "request.label",
      "systemLabels.requester",
      "request.key.requester",
      "systemLabels.cache",
      "request.key.stored",
      "result.label.stored",
      "systemLabels.origin",
      "result.label.origin",
      "result.value.origin",
      "result.label.response",
      "result.value.response",
    ],
  );
});

test("cache reuse classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = getChartSource("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 24, 60, 75, 105, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });
    curatedFonts.forEach((font) => {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      const markup = fixtures.render(preset, fixture.input, source, 150);
      assert.ok(markup.includes("<text"));
    });
  });
});
