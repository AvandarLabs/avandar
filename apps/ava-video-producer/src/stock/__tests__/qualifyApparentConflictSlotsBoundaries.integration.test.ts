/** Qualify Apparent Conflict face, rule, divider, brace, and legacy bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "qualify-apparent-conflict";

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
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("qualify apparent conflict admits Inter and rejects JetBrains Mono on the same claim boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    statements: [
      { ...base.statements[0], claim: "iiiiiiiiiiiiiiiiiiiiii" },
      base.statements[1],
    ],
  };
  const typography = {
    stroke: { default: 0 },
    text: {
      graphic: {
        data: { weight: 700, letterSpacing: 0.2 },
        mark: { size: 140, weight: 700 },
      },
    },
  };
  const interSource = _patchSemantic(typography, "inter");
  const monoSource = _patchSemantic(typography, "jetbrainsMono");
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, true, JSON.stringify(interReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, interSource, 72);
  });
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, false);
  assert.ok(
    _hasIssue(monoReport, "statements.0.claim", "word-overflow"),
    JSON.stringify(monoReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 72);
  }, /statements\.0\.claim/);
});

test("qualify apparent conflict catches central divider bisecting mark and thick-stroke rule and brace collisions", () => {
  fixtures.validateDocument({
    atomic: { strokeWidth: { zero: 0, max: 12 } },
    semantic: { stroke: { default: "$atomic.strokeWidth.max" } },
  });
  const belowInput = {
    ...stockContracts[preset].defaultInput,
    contextPlacement: "below" as const,
  };
  const zeroStroke = _patchSemantic({ stroke: { default: 0 } }, "inter");
  const authoredStroke = _patchSemantic(
    { stroke: { default: 2, scale: 1 } },
    "inter",
  );
  const thickStroke = _patchSemantic(
    { stroke: { default: 12, scale: 3 } },
    "inter",
  );
  const controlReport = fixtures.report(preset, belowInput, zeroStroke);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));

  const dividerReport = fixtures.report(preset, belowInput, authoredStroke);
  assert.equal(dividerReport.ok, false);
  assert.ok(
    _hasIssue(dividerReport, "mark", "word-overflow"),
    JSON.stringify(dividerReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, belowInput, authoredStroke, 90);
  }, /mark/);

  const thickReport = fixtures.report(preset, belowInput, thickStroke);
  assert.equal(thickReport.ok, false);
  assert.ok(
    _hasIssue(thickReport, "statements.0.context", "height-overflow") ||
      _hasIssue(thickReport, "statements.0.claim", "height-overflow") ||
      _hasIssue(thickReport, "connectorLabel", "height-overflow"),
    JSON.stringify(thickReport.issues),
  );

  const thinClaim = _getBounds(
    belowInput,
    authoredStroke,
    "statements.0.claim",
  );
  const thickClaim = _getBounds(belowInput, thickStroke, "statements.0.claim");
  assert.ok(
    thickClaim.y + thickClaim.height < thinClaim.y + thinClaim.height,
    "thick horizontal rule shrinks claim bottom bound",
  );
  assert.ok(
    thickClaim.x + thickClaim.width < thinClaim.x + thinClaim.width,
    "thick central divider shrinks left claim right bound",
  );

  const thinContext = _getBounds(
    belowInput,
    authoredStroke,
    "statements.0.context",
  );
  const thickContext = _getBounds(
    belowInput,
    thickStroke,
    "statements.0.context",
  );
  assert.ok(
    thickContext.y > thinContext.y,
    "thick horizontal rule pushes below-placed context top bound downward",
  );

  const thinConnector = _getBounds(
    belowInput,
    authoredStroke,
    "connectorLabel",
  );
  const thickConnector = _getBounds(belowInput, thickStroke, "connectorLabel");
  assert.ok(
    thickConnector.y > thinConnector.y,
    "thick joining brace pushes connectorLabel top bound downward",
  );

  const largeMarkBounds = _getBounds(
    belowInput,
    _patchSemantic(
      {
        stroke: { default: 2, scale: 1 },
        text: { graphic: { mark: { size: 160 } } },
      },
      "inter",
    ),
    "mark",
  );
  assert.ok(
    largeMarkBounds.y + largeMarkBounds.height <= 315,
    "wide mark clamps above the statement horizontal rule at y=316",
  );
});

test("qualify apparent conflict enforces legacy-neighbor rejection when mark remains Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const mixedLegacyReport = fixtures.report(
    preset,
    input,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(mixedLegacyReport, "openingLabel", "unsupported-geometry") &&
      _hasIssue(
        mixedLegacyReport,
        "statements.0.claim",
        "unsupported-geometry",
      ) &&
      _hasIssue(mixedLegacyReport, "connectorLabel", "unsupported-geometry"),
    JSON.stringify(mixedLegacyReport.issues),
  );
});
