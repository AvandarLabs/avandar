/** Outreach Household Revisits SVG paint and pure timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getOutreachHouseholdPoint,
  getOutreachTimelineFromTheme,
} from "../presets/OutreachHouseholdRevisits/OutreachHouseholdRevisitsTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/OutreachHouseholdRevisits/OutreachHouseholdRevisits.schema";

const preset = "outreach-household-revisits";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveLedgerText(
  input: Readonly<Input>,
  frame: number,
  slotId: string,
): string | undefined {
  const numCompleted = Math.min(
    input.visits.length,
    Math.max(0, Math.floor(((frame - 36) / 72) * input.visits.length)),
  );
  const completed = input.visits.slice(0, numCompleted);
  const visited = new Set(
    completed.map((visit) => {
      return visit.householdId;
    }),
  );
  const contacted = new Set(
    completed
      .filter((visit) => {
        return visit.contacted;
      })
      .map((visit) => {
        return visit.householdId;
      }),
  );
  const map: Record<string, string> = {
    "ledger.visits.value": String(completed.length),
    "ledger.visited.value": String(visited.size),
    "ledger.contacted.value": String(contacted.size),
    "ledger.noContact.value": String(visited.size - contacted.size),
    "ledger.unvisited.value": String(input.households.length - visited.size),
    "ledger.denominator.value": String(input.households.length),
  };
  return map[slotId];
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const liveText = _getLiveLedgerText(input, frame, slot.slotId);
    const activeSlot =
      liveText !== undefined ? { ...slot, text: liveText } : slot;
    const measured = getStockTextLayoutFromSlot(activeSlot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchTempoSource(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

function _assertWorkerAgreement(
  input: Readonly<Input>,
  tempo: number,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(_patchTempoSource(tempo));
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getOutreachTimelineFromTheme(input, resolved)[frame];
  const duration = 72 / input.visits.length;
  const eventIndex = Math.min(
    input.visits.length - 1,
    Math.max(0, Math.floor((frame - 36) / duration)),
  );
  const household = input.households.find((item) => {
    return item.id === input.visits[eventIndex].householdId;
  });
  const previous =
    eventIndex > 0
      ? input.households.find((item) => {
          return item.id === input.visits[eventIndex - 1].householdId;
        })
      : undefined;
  assert.ok(household);
  const from = previous
    ? getOutreachHouseholdPoint(previous)
    : { x: 70, y: 380 };
  const to = getOutreachHouseholdPoint(household);
  const travelProgress = motion.ramp(
    frame,
    36 + eventIndex * duration,
    duration,
    motion.travel.easing,
  );
  assert.ok(
    Math.abs(
      pose.x - Motion.mix({ t: travelProgress, from: from.x, to: to.x }),
    ) < 1e-3,
  );
  assert.ok(
    Math.abs(
      pose.y - Motion.mix({ t: travelProgress, from: from.y, to: to.y }),
    ) < 1e-3,
  );
}

test("outreach household revisits pure timeline agrees with makeVideoMotionFromTokens within 1e-3", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    [0, 42, 60, 84, 102, 150].forEach((frame) => {
      _assertWorkerAgreement(input, tempo, frame);
    });
  });
});

test("outreach household revisits painted SVG spans match preflight across frames, toggles, and Classic", () => {
  const input = stockContracts[preset].fixtures[3].input;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [24, 72, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
  const hiddenMarkup = fixtures.render(
    preset,
    { ...input, showUniqueLedger: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="ledger\.visits\.value"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="copy\.visited"/);
  const classicSource = fixtures.classic();
  const defaultInput = stockContracts[preset].defaultInput;
  assert.equal(fixtures.report(preset, defaultInput, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicSource, 150);
  });
});

test("outreach household revisits admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].fixtures[3].input;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("outreach household revisits checked paint components throw individually in direct render", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const source = fixtures.theme("figtreeStudio");
  assert.throws(() => {
    return fixtures.renderDirect(
      preset,
      { ...base, sceneLabel: "Outreach 界" },
      source,
      150,
    );
  }, /sceneLabel/);
  const badHousehold: Input = {
    ...base,
    households: base.households.map((item, index) => {
      return index === 0 ? { ...item, label: "Home 界" } : item;
    }),
  };
  assert.deepEqual(
    fixtures.report(preset, badHousehold, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["households.0.label"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, badHousehold, source, 150);
  }, /households\.0\.label/);
  const badLedger: Input = {
    ...base,
    copy: { ...base.copy, denominator: "Homes 界" },
  };
  assert.deepEqual(
    fixtures.report(preset, badLedger, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.denominator"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, badLedger, source, 150);
  }, /copy\.denominator/);
});
