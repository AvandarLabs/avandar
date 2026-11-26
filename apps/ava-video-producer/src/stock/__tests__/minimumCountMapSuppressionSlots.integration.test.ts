/** Minimum Count Map Suppression slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { Input } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression.schema";

const preset = "minimum-count-map-suppression";

function _getSlotIds(input: Input): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("minimum count map suppression declares banner, threshold, cell, and mounted count slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.context",
    "copy.before",
    "copy.after",
    "labels.local",
    "labels.public",
    "labels.suppressed",
    "labels.zero",
    "labels.missing",
    "minimum",
    "cells.0.local.label",
    "cells.0.local.count",
    "cells.1.local.label",
    "cells.1.local.count",
    "cells.2.local.label",
    "cells.2.local.count",
    "cells.3.local.label",
    "cells.0.public.label",
    "cells.1.public.label",
    "cells.2.public.label",
    "cells.3.public.label",
    "cells.1.public.count",
    "cells.2.public.count",
  ]);
  const hiddenLocalIds = _getSlotIds({
    ...defaultInput,
    showLocalCounts: false,
  });
  assert.equal(hiddenLocalIds.includes("cells.0.local.count"), false);
  assert.equal(hiddenLocalIds.includes("cells.1.public.count"), true);
});

test("minimum count map suppression admits shipped fixtures across Classic and curated faces", () => {
  (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
    (font) => {
      const source = fixtures.theme(font);
      stockContracts[preset].fixtures.forEach((fixture) => {
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [40, 121, 150].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      });
    },
  );
});
