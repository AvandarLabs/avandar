import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { TextFitPreflightError } from "../../showcase/textFit/TextFitPreflightError";
import { drawStock } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { prepareStockFitWitness } from "./stockFitDiagnostics.fixtures";
import type {
  FilmTextFitIssue,
  FilmTextFitReport,
} from "../../showcase/textFit/filmTextFit.types";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import type { StockFitWitness } from "./stockFitDiagnostics.fixtures";

const TRIAGE_FRAME = 90;
const OVERSHOOT = [0.25, 0, 0.75, 2];
const ROW_TOKENS = [
  "rows.0.token",
  "rows.1.token",
  "rows.2.token",
  "rows.3.token",
];
const CURATED_THEMES = [
  ["figtree-studio", "figtreeStudio"],
  ["inter-studio", "inter"],
] as const;

function _buildMotionCurveMessage(field: string): string {
  return `Motion curve ${field} can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.`;
}

function _createTravelPatch(easing: readonly number[]): VideoThemePatch {
  return {
    other: {
      video: {
        semantic: { motion: { easingProfile: "authored", travel: { easing } } },
      },
    },
  };
}

function _createWitness({
  request = { preset: "coordinate-quality-triage" },
  themeId,
  patch,
}: Readonly<{
  request?: StockRequest;
  themeId: string;
  patch: VideoThemePatch;
}>): StockFitWitness {
  return { request, themeId, patches: [patch] };
}

function _createOvershootWitness(themeId: string): StockFitWitness {
  return _createWitness({ themeId, patch: _createTravelPatch(OVERSHOOT) });
}

function _getSecondRowTokenIssue(
  report: Readonly<FilmTextFitReport>,
): FilmTextFitIssue {
  const issue = report.issues.find(propEq("slotId", "rows.1.token"));
  assert.ok(issue, JSON.stringify(report.issues));
  return issue;
}

function _getRefusalMessages(
  witness: StockFitWitness,
): Array<string | undefined> {
  const { report } = prepareStockFitWitness(witness);
  const refusals = report.issues.filter(
    propEq("reason", "unsupported-geometry"),
  );
  assert.ok(refusals.length > 0, JSON.stringify(report.issues));
  return refusals.map(prop("message"));
}

CURATED_THEMES.forEach(([themeId]) => {
  test(`${themeId} refuses every Coordinate Quality Triage row token as unsupported-geometry under an overshooting travel curve`, () => {
    const { report } = prepareStockFitWitness(_createOvershootWitness(themeId));
    assert.deepEqual(
      report.issues
        .map(({ slotId, reason }) => {
          return `${slotId}|${reason}`;
        })
        .sort(),
      ROW_TOKENS.map((slotId) => {
        return `${slotId}|unsupported-geometry`;
      }),
    );
  });
});

CURATED_THEMES.forEach(([themeId, fontId]) => {
  test(`${themeId} names motion.travel.easing in the row token's report issue`, () => {
    const { report } = prepareStockFitWitness(_createOvershootWitness(themeId));
    const issue = _getSecondRowTokenIssue(report);
    const { item, field, fieldPath, tokenPath, instanceId, reason } = issue;
    assert.deepEqual(
      { item, field, fieldPath, tokenPath, instanceId, reason },
      {
        item: "coordinate-quality-triage",
        field: "input.rows.1.id",
        fieldPath: ["input", "rows", 1, "id"],
        tokenPath: "text.graphic.data",
        instanceId: "400",
        reason: "unsupported-geometry",
      },
    );
    assert.equal(issue.fontId, fontId);
    assert.equal(
      issue.message,
      _buildMotionCurveMessage("motion.travel.easing"),
    );
  });
});

CURATED_THEMES.forEach(([themeId]) => {
  test(`${themeId} names motion.travel.easing in the row token's CLI line`, () => {
    const { report } = prepareStockFitWitness(_createOvershootWitness(themeId));
    const message = _buildMotionCurveMessage("motion.travel.easing");
    assert.ok(
      new TextFitPreflightError(report).message
        .split("\n")
        .includes(
          `coordinate-quality-triage: input.rows.1.id (rows.1.token, text.graphic.data): ${message}`,
        ),
    );
  });
});

CURATED_THEMES.forEach(([themeId]) => {
  test(`${themeId} frame ${TRIAGE_FRAME} report gives the row token the travel curve as its field`, () => {
    const witness = _createOvershootWitness(themeId);
    const { source } = prepareStockFitWitness(witness);
    const atFrame = getRenderedTextFitReport({
      request: witness.request,
      outerSource: source,
      frames: [TRIAGE_FRAME],
    });
    const issue = atFrame.issues.find(propEq("slotId", "rows.1.token"));
    assert.ok(issue, JSON.stringify(atFrame.issues));
    assert.equal(issue.reason, "unsupported-geometry");
    assert.equal(issue.field, "motion.travel.easing");
  });
});

// Drawing throws at the first refused text, and rows draw in input order.
CURATED_THEMES.forEach(([themeId]) => {
  test(`${themeId} drawing at frame ${TRIAGE_FRAME} throws the motion-curve message for the first row token`, () => {
    const witness = _createOvershootWitness(themeId);
    const { source } = prepareStockFitWitness(witness);
    assert.throws(() => {
      return drawStock(witness.request, source, TRIAGE_FRAME);
    }, /stock-graphic\/rows\.0\.token: unsupported-geometry \(field rows\.0\.id\): Motion curve motion\.travel\.easing can leave the 0 to 1 range/u);
  });
});

test("an overshooting named easing profile is named in the row token's message", () => {
  const { report } = prepareStockFitWitness(
    _createWitness({
      themeId: "figtree-studio",
      patch: {
        other: {
          video: {
            semantic: {
              motion: {
                easingProfile: "snappy",
                easingProfiles: { snappy: OVERSHOOT },
              },
            },
          },
        },
      },
    }),
  );
  const issue = _getSecondRowTokenIssue(report);
  assert.equal(issue.reason, "unsupported-geometry");
  assert.equal(
    issue.message,
    _buildMotionCurveMessage("motion.easingProfiles.snappy"),
  );
});

// The refusal follows the curve, not the sampled frames: a sampled check
// cannot see an overshoot that falls between two samples.
test("a mild travel overshoot that keeps every token on the canvas is still refused under a curated theme", () => {
  const { report } = prepareStockFitWitness(
    _createWitness({
      themeId: "figtree-studio",
      patch: _createTravelPatch([0.3, 0, 0.7, 1.1]),
    }),
  );
  const message = _buildMotionCurveMessage("motion.travel.easing");
  assert.deepEqual(
    report.issues
      .map(({ slotId, reason, message: text }) => {
        return `${slotId}|${reason}|${text}`;
      })
      .sort(),
    ROW_TOKENS.map((slotId) => {
      return `${slotId}|unsupported-geometry|${message}`;
    }),
  );
});

test("Classic admits and draws Coordinate Quality Triage under an overshooting travel curve", () => {
  const witness = _createOvershootWitness("classic");
  const { report, source } = prepareStockFitWitness(witness);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return drawStock(witness.request, source, TRIAGE_FRAME);
  });
});

test("Portable Work Transfer admits an overshooting travel curve and draws its folio inside bounds", () => {
  const request: StockRequest = { preset: "portable-work-transfer" };
  const { report, source } = prepareStockFitWitness(
    _createWitness({
      request,
      themeId: "figtree-studio",
      patch: _createTravelPatch(OVERSHOOT),
    }),
  );
  assert.deepEqual(report.issues, []);
  // The folio leaves the gap between the tools at 300 and stops at 492.
  Array.from({ length: 24 }, (_, index) => {
    return 85 + index;
  }).forEach((frame) => {
    const folioX = Number(
      drawStock(request, source, frame).match(
        /data-folio="one"[^>]* x="([^"]+)"/u,
      )?.[1],
    );
    assert.ok(folioX >= 300 && folioX <= 492, `f${frame}: ${folioX}`);
  });
});

// Disclosure Aperture does not name the curve it checks, so its refusal keeps
// the generic message.
test("Disclosure Aperture, which names no curve, keeps its generic refusal message", () => {
  const messages = _getRefusalMessages(
    _createWitness({
      request: { preset: "disclosure-aperture" },
      themeId: "figtree-studio",
      patch: _createTravelPatch(OVERSHOOT),
    }),
  );
  messages.forEach((message) => {
    assert.equal(message, "unsupported-geometry (figtreeStudio/400)");
  });
});
