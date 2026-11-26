/** Classroom Day Presence slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";

const preset = "classroom-day-presence";

function _getSlotIdSet(input: unknown): ReadonlySet<string> {
  return new Set(
    fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
  );
}

test("classroom day presence declares unknown and impression slots only when mounted", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const defaultSlots = fixtures.slots(preset, defaultInput, fixtures.theme());
  const defaultIds: ReadonlySet<string> = new Set(
    defaultSlots.map((slot) => {
      return slot.slotId;
    }),
  );
  assert.ok(defaultIds.has("learners.3.unknown"));
  assert.equal(defaultIds.has("learners.0.unknown"), false);
  assert.ok(defaultIds.has("learners.0.impressions.0"));
  assert.ok(defaultIds.has("days.0.number"));
  assert.deepEqual(
    defaultSlots.find((slot) => {
      return slot.slotId === "totals.present";
    })?.envelopeTexts,
    ["4 / 6", "5 / 6"],
  );

  const minimumIds = _getSlotIdSet(stockContracts[preset].fixtures[1].input);
  assert.equal(
    [...minimumIds].some((slotId) => {
      return /\.impressions\./.test(slotId);
    }),
    false,
  );
  assert.equal(
    [...minimumIds].some((slotId) => {
      return /^learners\.\d+\.unknown$/.test(slotId);
    }),
    false,
  );
});

test("classroom day presence classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedPass: ReadonlySet<string> = new Set([
    "default",
    "minimum",
    "changed",
  ]);
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        const shouldPass = font === "arial" || curatedPass.has(fixture.id);
        assert.equal(
          report.ok,
          shouldPass,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        if (shouldPass) {
          [24, 76, 150].forEach((frame) => {
            assert.doesNotThrow(() => {
              return fixtures.render(preset, fixture.input, source, frame);
            });
          });
        } else {
          assert.ok(
            report.issues.some((issue) => {
              return issue.reason === "unsupported-sequence";
            }),
            `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
          );
        }
      });
    },
  );
});
