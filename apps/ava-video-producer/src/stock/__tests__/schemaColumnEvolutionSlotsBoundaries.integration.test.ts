/** Schema Column Evolution face, rounded-box, notch, and clearance checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "schema-column-evolution";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("schema column evolution admits JetBrains Mono and rejects Inter on the same header wrap boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    fields: {
      ...base.fields,
      existingLabel: "WWWWWW WWWWWW WWWWWW",
    },
  };
  const boldWide = {
    text: {
      graphic: {
        data: { weight: "700", letterSpacing: 0.4 },
      },
    },
  };
  const monoSource = _patchSemantic(boldWide, "jetbrainsMono", 2);
  const interSource = _patchSemantic(boldWide, "inter", 2);
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "fields.existingLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /fields\.existingLabel/);
});

test("schema column evolution enforces rounded header and row corner insets from corner.scale", () => {
  const base = stockContracts[preset].defaultInput;
  const roundedSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { scale: 3 } }),
  );
  const squareSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { scale: 0 } }),
  );
  const roundedRowLabel = roundedSlots.find((slot) => {
    return slot.slotId === "earlierRecords.0.label";
  });
  const squareRowLabel = squareSlots.find((slot) => {
    return slot.slotId === "earlierRecords.0.label";
  });
  assert.ok(
    roundedRowLabel?.availableBounds && squareRowLabel?.availableBounds,
  );
  assert.ok(
    roundedRowLabel.availableBounds.x > squareRowLabel.availableBounds.x,
  );
  assert.ok(
    roundedRowLabel.availableBounds.width <
      squareRowLabel.availableBounds.width,
  );
  const roundedHeader = roundedSlots.find((slot) => {
    return slot.slotId === "fields.existingLabel";
  });
  const squareHeader = squareSlots.find((slot) => {
    return slot.slotId === "fields.existingLabel";
  });
  assert.ok(roundedHeader?.availableBounds && squareHeader?.availableBounds);
  assert.ok(roundedHeader.availableBounds.x > squareHeader.availableBounds.x);
});

test("schema column evolution rejects later-notch stroke collisions against laterRecord.label and laterRecord.id", () => {
  const base = stockContracts[preset].defaultInput;
  const heavyNotch = _patchSemantic({
    stroke: { emphasis: 12, scale: 3 },
    text: { graphic: { data: { stroke: 10 } } },
  });
  const report = fixtures.report(preset, base, heavyNotch);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "laterRecord.label", "word-overflow") &&
      _hasIssue(report, "laterRecord.id", "word-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, base, heavyNotch, 150);
  }, /laterRecord\.(label|id)/);
});

test("schema column evolution keeps header ceiling, entering-row clearance, and transitive row clearance under whitespace gaps", () => {
  const base = stockContracts[preset].defaultInput;
  const tallBefore = {
    ...base,
    phaseLabels: {
      ...base.phaseLabels,
      before: `${"W".repeat(9)} ${"W".repeat(9)} ${"W".repeat(9)}`,
    },
  };
  const headerCollision = fixtures.report(
    preset,
    tallBefore,
    _patchSemantic(
      { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
      "figtreeStudio",
      3.5,
    ),
  );
  assert.equal(headerCollision.ok, false);
  assert.ok(
    _hasIssue(headerCollision, "phaseLabels.before", "height-overflow"),
    JSON.stringify(headerCollision.issues),
  );

  const whitespaceMiddle = {
    ...base,
    earlierRecords: [
      { ...base.earlierRecords[0], recordedValue: " " },
      base.earlierRecords[1],
    ],
    phaseLabels: {
      ...base.phaseLabels,
      later: " ",
    },
  };
  const slots = fixtures.slots(
    preset,
    whitespaceMiddle,
    getChartSource("figtreeStudio"),
  );
  const evidence = slots.find((slot) => {
    return slot.slotId === "evidenceLabel";
  });
  assert.ok(evidence?.availableBounds);
  assert.equal(evidence.availableBounds.y, 448.5);
  const row0Label = slots.find((slot) => {
    return slot.slotId === "earlierRecords.0.label";
  });
  const row0Added = slots.find((slot) => {
    return slot.slotId === "earlierRecords.0.addedValue";
  });
  const baselineAdded = fixtures
    .slots(preset, base, getChartSource("figtreeStudio"))
    .find((slot) => {
      return slot.slotId === "earlierRecords.0.addedValue";
    });
  assert.ok(
    row0Label && row0Added?.availableBounds && baselineAdded?.availableBounds,
  );
  assert.ok(row0Added.availableBounds.x > 80.5);
  assert.ok(row0Added.availableBounds.x > row0Label.x);
  assert.ok(baselineAdded.availableBounds.x > row0Added.availableBounds.x);
});

test("schema column evolution enforces opening-frame right canvas clearance on fields.addedLabel", () => {
  const base = stockContracts[preset].defaultInput;
  const fullWidthAdded = {
    ...base,
    fields: {
      ...base.fields,
      addedLabel: "W".repeat(20),
    },
  };
  const strokedWide = _patchSemantic(
    {
      text: {
        graphic: { data: { letterSpacing: 0.375, stroke: 12 } },
      },
    },
    "jetbrainsMono",
    1.5,
  );
  const slots = fixtures.slots(preset, fullWidthAdded, strokedWide);
  const addedSlot = slots.find((slot) => {
    return slot.slotId === "fields.addedLabel";
  });
  assert.ok(addedSlot?.availableBounds);
  assert.equal(
    addedSlot.availableBounds.x + addedSlot.availableBounds.width,
    850,
  );
  const report = fixtures.report(preset, fullWidthAdded, strokedWide);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "fields.addedLabel", "word-overflow"),
    JSON.stringify(report.issues),
  );
});

test("schema column evolution rejects row text penetrating the inner rounded-corner stroke arc", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    earlierRecords: [{ id: "g", label: "a", recordedValue: "a" }],
    laterRecord: {
      id: "h",
      label: "a",
      recordedValue: "a",
      addedValue: "a",
    },
  };
  const roundedChip = _patchSemantic(
    {
      corner: { chip: 30 },
      text: { graphic: { data: { weight: "700", stroke: 0.3 } } },
    },
    "inter",
    1.5,
  );
  const report = fixtures.report(preset, input, roundedChip);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "earlierRecords.0.id", "word-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roundedChip, 150);
  }, /earlierRecords\.0\.id/);
});
