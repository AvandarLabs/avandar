/** Expertise Role Exchange checked paint, face matrix, and legacy guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { HANDOFF_CUE } from "../presets/ExpertiseRoleExchange/exchangeTiming";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ExpertiseRoleExchange/ExpertiseRoleExchange.schema";

const preset = "expertise-role-exchange";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isMountedAtFrame(
  input: Input,
  slotId: string,
  frame: number,
): boolean {
  const activeTopicIndex = frame < HANDOFF_CUE ? 0 : 1;
  if (slotId === "topics.0.active") {
    return activeTopicIndex === 0;
  }
  if (slotId === "topics.1.active") {
    return activeTopicIndex === 1;
  }
  const activeExpertId = input.topics[activeTopicIndex].expertId;
  if (slotId === "people.0.demonstrates") {
    return input.people[0].id === activeExpertId;
  }
  if (slotId === "people.0.learns") {
    return input.people[0].id !== activeExpertId;
  }
  if (slotId === "people.1.demonstrates") {
    return input.people[1].id === activeExpertId;
  }
  if (slotId === "people.1.learns") {
    return input.people[1].id !== activeExpertId;
  }
  return true;
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (!_isMountedAtFrame(input, slot.slotId, frame)) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("expertise role exchange painted SVG spans match preflight across first demonstration, handoff, and closing poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [50, 88, 120, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const oppositeInput = stockContracts[preset].fixtures[3].input;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, oppositeInput, interSource).ok, true);
  [50, 120, 150].forEach((frame) => {
    _assertPaintedFrame(oppositeInput, interSource, frame);
  });
});

test("expertise role exchange admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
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

test("expertise role exchange rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].defaultInput,
    closingLabel: "Shared learning 界",
  };
  const classicReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("arial"),
  );
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, fixtures.theme("arial"), 150);
  });

  const curatedReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(curatedReport.ok, false);
  assert.ok(
    curatedReport.issues.some((issue) => {
      return (
        issue.slotId === "closingLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(curatedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      missingGlyph,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});
