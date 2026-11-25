/** Expertise Role Exchange face, worktable stroke, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ExpertiseRoleExchange/ExpertiseRoleExchange.schema";

const preset = "expertise-role-exchange";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("expertise role exchange admits JetBrains Mono and rejects Inter on the same closing face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    closingLabel: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.35,
  });

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "closingLabel", "line-overflow") ||
      _hasIssue(interReport, "closingLabel", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /closingLabel/);
});

test("expertise role exchange tightens demonstration label against scaled worktable stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const wideDemoInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      demonstrates: "WWWWWWWWWWWWWWW",
    },
  };
  const thinSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { thin: 1 },
            multiplier: { one: 1 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.thin",
              scale: "$atomic.multiplier.one",
            },
          },
        },
      },
    },
  });
  const heavySource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
  const controlReport = fixtures.report(preset, wideDemoInput, thinSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const thinBounds = _getBounds(
    wideDemoInput,
    thinSource,
    "people.0.demonstrates",
  );
  const heavyBounds = _getBounds(
    wideDemoInput,
    heavySource,
    "people.0.demonstrates",
  );
  assert.ok(
    heavyBounds.x + heavyBounds.width < thinBounds.x + thinBounds.width,
    "scaled worktable emphasis stroke tightens people.0.demonstrates right clearance",
  );
  const heavyReport = fixtures.report(preset, wideDemoInput, heavySource);
  assert.equal(heavyReport.ok, false);
  assert.ok(
    _hasIssue(heavyReport, "people.1.demonstrates", "word-overflow"),
    JSON.stringify(heavyReport.issues),
  );
});

test("expertise role exchange enforces transitive clearance across whitespace participant roleLabel", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceRole: Input = {
    ...base,
    people: [
      { ...base.people[0], label: "WWWWWW WWWWWW WWWW", roleLabel: " " },
      base.people[1],
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const controlReport = fixtures.report(preset, whitespaceRole, compactSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const person0Bounds = _getBounds(
    whitespaceRole,
    tallSource,
    "people.0.label",
  );
  const topicBounds = _getBounds(whitespaceRole, tallSource, "topics.0.active");
  assert.ok(
    person0Bounds.y + person0Bounds.height < 245 && topicBounds.y > 95,
    "transitive clearance binds people.0.label and topics.0.active across whitespace roleLabel",
  );
});
