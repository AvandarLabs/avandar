/** Support Request Response face, corner, tail, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SupportRequestResponse/SupportRequestResponse.schema";

const preset = "support-request-response";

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

test("support request response admits JetBrains Mono and rejects Inter on the same bubble face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    requestText: "WWWWWWWWW WWWWWWWWW WWWWWWWWW WWWWWWWWW",
  };
  fixtures.validateDocument({
    atomic: { letterSpacing: { wide: 0.35 } },
  });
  const typography = {
    text: { graphic: { data: { weight: 700, letterSpacing: 0.35 } } },
  };
  const monoSource = _patchSemantic(typography, "jetbrainsMono", 2);
  const interSource = _patchSemantic(typography, "inter", 2);

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "requestText", "line-overflow") ||
      _hasIssue(interReport, "requestText", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /requestText/);
});

test("support request response enforces additive bubble panel corner insets and colleague-to-head bounds", () => {
  fixtures.validateDocument({
    semantic: { corner: { panel: "$radius.xl" } },
  });
  const input = stockContracts[preset].defaultInput;
  const squareSource = _patchSemantic(
    { corner: { panel: 0, scale: 0 } },
    "inter",
  );
  const roundedSource = _patchSemantic(
    { corner: { panel: 24, scale: 3 } },
    "inter",
  );
  const squareBubble = _getBounds(input, squareSource, "requestText");
  const roundedBubble = _getBounds(input, roundedSource, "requestText");
  assert.ok(
    roundedBubble.x > squareBubble.x &&
      roundedBubble.x + roundedBubble.width <
        squareBubble.x + squareBubble.width,
    "panel corner insets shrink speech-bubble available width additively",
  );

  const tallColleague: Input = {
    ...input,
    people: { requester: "Sam", colleague: "WWWWWW WWWWWW WWWW" },
  };
  const tallSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    2.4,
  );
  assert.equal(
    fixtures.report(preset, input, tallSource).ok,
    true,
    "short colleague clears head even at lineHeight 2.4",
  );
  const headCollision = fixtures.report(preset, tallColleague, tallSource);
  assert.equal(headCollision.ok, false);
  assert.ok(
    _hasIssue(headCollision, "people.colleague", "height-overflow"),
    JSON.stringify(headCollision.issues),
  );
});

test("support request response enforces transitive lower-column clearance across whitespace open label", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceOpen: Input = {
    ...base,
    labels: {
      ...base.labels,
      ownedBy: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWW",
      open: " ",
    },
  };
  const compactSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    1.5,
  );
  const tallSource = _patchSemantic(
    { text: { graphic: { data: { weight: 700, letterSpacing: 0.4 } } } },
    "inter",
    2.4,
  );
  assert.equal(fixtures.report(preset, whitespaceOpen, compactSource).ok, true);
  const ownedBounds = _getBounds(whitespaceOpen, tallSource, "labels.ownedBy");
  const exampleBounds = _getBounds(
    whitespaceOpen,
    tallSource,
    "labels.example",
  );
  assert.ok(
    ownedBounds.y + ownedBounds.height <= 570 && exampleBounds.y >= 448,
    "transitive clearance binds labels.ownedBy and labels.example across whitespace labels.open",
  );
});
