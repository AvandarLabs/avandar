/** Term Limited Revenue Share face, stroke, dot, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TermLimitedRevenueShare/TermLimitedRevenueShare.schema";

const preset = "term-limited-revenue-share";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

test("term limited revenue share admits JetBrains Mono and rejects Inter on the same legend face boundary", () => {
  const base: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: false,
  };
  const boundaryInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      operating: "WWWWWWWWWW WWWWWWWWWW WWWWWg",
    },
  };
  fixtures.validateDocument({
    atomic: { letterSpacing: { wide: 0.4 } },
  });
  const typography = {
    text: {
      graphic: { data: { weight: 700, letterSpacing: 0.4, stroke: 2 } },
    },
  };
  const monoSource = _patchSemantic(typography, "jetbrainsMono", 2.4);
  const interSource = _patchSemantic(typography, "inter", 2.4);

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.operating", "height-overflow") &&
      _hasIssue(interReport, "copy.example", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.operating|copy\.example/);
});

test("term limited revenue share catches TermTurn heavy-stroke growth and amount-dot clearance", () => {
  fixtures.validateDocument({
    atomic: { strokeWidth: { max: 12 }, size: { large: 26 } },
    semantic: {
      stroke: { heavy: "$atomic.strokeWidth.max" },
    },
  });
  const stackedInput: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: true,
    periods: [
      {
        ...stockContracts[preset].defaultInput.periods[0],
        receiptsMinor: 1000000,
        operatingOutflowMinor: 600000,
      },
      {
        ...stockContracts[preset].defaultInput.periods[1],
        receiptsMinor: 1000000,
        operatingOutflowMinor: 600000,
      },
    ],
  };
  const normalSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, stackedInput, normalSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, stackedInput, normalSource, 150);
  });

  const wideAmountSource = _patchSemantic(
    { text: { graphic: { data: { size: 26 } } } },
    "inter",
  );
  const dotCollisionReport = fixtures.report(
    preset,
    stackedInput,
    wideAmountSource,
  );
  assert.equal(dotCollisionReport.ok, false);
  assert.ok(
    _hasIssue(dotCollisionReport, "periods.0.amounts.0", "word-overflow"),
    JSON.stringify(dotCollisionReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, wideAmountSource, 150);
  });

  const heavyTurnSource = _patchSemantic(
    { stroke: { heavy: 12, scale: 3 } },
    "inter",
  );
  const stackedNearTurn: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: false,
  };
  const termSlotsDefault = fixtures.slots(
    preset,
    stackedNearTurn,
    normalSource,
  );
  const termSlotsHeavy = fixtures.slots(
    preset,
    stackedNearTurn,
    heavyTurnSource,
  );
  const defaultTermSlot = termSlotsDefault.find((slot) => {
    return slot.slotId === "arrangement.termBoundaryLabel";
  });
  const heavyTermSlot = termSlotsHeavy.find((slot) => {
    return slot.slotId === "arrangement.termBoundaryLabel";
  });
  assert.ok(defaultTermSlot?.availableBounds && heavyTermSlot?.availableBounds);
  assert.ok(
    heavyTermSlot.availableBounds.x > defaultTermSlot.availableBounds.x,
    "scaling TermTurn stroke.heavy widens its left clearance boundary",
  );
});

test("term limited revenue share enforces transitive legend-to-example and period-to-strip vertical clearance", () => {
  const base: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: false,
  };
  const tallLegendInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      operating: "WWWWWWWWWW WWWWWWWWWW WWWWWg",
    },
  };
  const compactSource = _patchSemantic(
    {
      text: {
        graphic: { data: { weight: 700, letterSpacing: 0.4, stroke: 2 } },
      },
    },
    "inter",
    1.5,
  );
  assert.equal(
    fixtures.report(preset, tallLegendInput, compactSource).ok,
    true,
    "control passes at normal lineHeight",
  );

  const tallSource = _patchSemantic(
    {
      text: {
        graphic: { data: { weight: 700, letterSpacing: 0.4, stroke: 2 } },
      },
    },
    "inter",
    2.4,
  );
  const legendCollisionReport = fixtures.report(
    preset,
    tallLegendInput,
    tallSource,
  );
  assert.equal(legendCollisionReport.ok, false);
  assert.ok(
    _hasIssue(legendCollisionReport, "copy.operating", "height-overflow") &&
      _hasIssue(legendCollisionReport, "copy.example", "height-overflow"),
    JSON.stringify(legendCollisionReport.issues),
  );

  const emptyMiddleLegend: Input = {
    ...base,
    copy: {
      ...base.copy,
      operating: "WWWWWWWWWW WWWWWWWWWW WWWWWW",
      distribution: " ",
      retained: "Retained",
    },
  };
  const emptyMiddleSlots = fixtures.slots(
    preset,
    emptyMiddleLegend,
    tallSource,
  );
  const operatingSlot = emptyMiddleSlots.find((slot) => {
    return slot.slotId === "copy.operating";
  });
  const retainedSlot = emptyMiddleSlots.find((slot) => {
    return slot.slotId === "copy.retained";
  });
  assert.ok(operatingSlot?.availableBounds && retainedSlot?.availableBounds);
  assert.ok(
    operatingSlot.availableBounds.x + operatingSlot.availableBounds.width <=
      retainedSlot.x,
    "copy.operating keeps transitive right clearance across whitespace distribution",
  );
});
