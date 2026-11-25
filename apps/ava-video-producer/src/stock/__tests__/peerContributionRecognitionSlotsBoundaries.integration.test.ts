/** Peer Contribution Recognition face, corner, fold, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PeerContributionRecognition/PeerContributionRecognition.schema";

const preset = "peer-contribution-recognition";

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

test("peer contribution recognition admits JetBrains Mono and rejects Inter on the same acknowledgment face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    acknowledgment: {
      ...base.acknowledgment,
      text: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW",
    },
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
    _hasIssue(interReport, "acknowledgment.text", "line-overflow") ||
      _hasIssue(interReport, "acknowledgment.text", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /acknowledgment\.text/);
});

test("peer contribution recognition enforces additive spoken corner insets and note dog-ear fold clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const squareSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { zero: 0 } },
          semantic: { corner: { scale: "$atomic.multiplier.zero" } },
        },
      },
    },
  });
  const roundedSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { triple: 3 } },
          semantic: { corner: { scale: "$atomic.multiplier.triple" } },
        },
      },
    },
  });
  const controlReport = fixtures.report(preset, base, squareSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const squareAck = _getBounds(base, squareSource, "acknowledgment.text");
  const roundedAck = _getBounds(base, roundedSource, "acknowledgment.text");
  assert.ok(
    roundedAck.x > squareAck.x &&
      roundedAck.x + roundedAck.width < squareAck.x + squareAck.width,
    "scaled spoken corner radius shrinks acknowledgment available width additively",
  );

  const noteLongFirstLine: Input = {
    ...base,
    acknowledgment: {
      text: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
      form: "note",
    },
  };
  const spokenControl: Input = {
    ...noteLongFirstLine,
    acknowledgment: { ...noteLongFirstLine.acknowledgment, form: "spoken" },
  };
  const interSource = fixtures.theme("inter");
  assert.equal(
    fixtures.report(preset, spokenControl, interSource).ok,
    true,
    "spoken form has no top-right note fold so the long first line fits",
  );
  const noteReport = fixtures.report(preset, noteLongFirstLine, interSource);
  assert.equal(noteReport.ok, false);
  assert.ok(
    _hasIssue(noteReport, "acknowledgment.text", "height-overflow") ||
      _hasIssue(noteReport, "acknowledgment.text", "word-overflow"),
    JSON.stringify(noteReport.issues),
  );
});

test("peer contribution recognition enforces transitive clearance across whitespace contribution caption", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const whitespaceCaption: Input = {
    ...base,
    showAuthorshipTab: true,
    people: {
      contributor: "WWWWWWWWWWWWWWWWWW",
      colleague: "Jo",
    },
    contributions: [
      { ...base.contributions[0], label: " " },
      base.contributions[1],
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 400,
  });
  const controlReport = fixtures.report(
    preset,
    whitespaceCaption,
    compactSource,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const contribBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "people.contributor",
  );
  const colleagueBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "people.colleague",
  );
  const authorBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "contributions.0.author",
  );
  assert.ok(
    contribBounds.x + contribBounds.width <= 300 &&
      colleagueBounds.x >= 690 &&
      authorBounds.y >= 344.5,
    "transitive clearance binds contributor, author tabs, colleague, and acknowledgment across whitespace caption",
  );
});
