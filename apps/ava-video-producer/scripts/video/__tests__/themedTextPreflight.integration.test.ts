/**
 * Cross-entry-point preflight tests proving CLI validation, preview, direct
 * rendering, stock motion rendering, showcase export preparation, and caption
 * requests share one fit report and never trust client validity flags.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  makeMixedStoryboardFilm,
  makeMixedStoryboardPlan,
  OVERFLOW_EXPORT_BODY,
  OVERFLOW_FORK_INPUT,
} from "../../../src/showcase/textFit/__tests__/filmTextFit.fixtures";
import {
  makeChoiceTestTheme,
  makeCompactCaptionTestTheme,
} from "../../../src/showcase/textFit/__tests__/filmTextFit.themeFixtures";
import { getFilmTextFitReport } from "../../../src/showcase/textFit/getFilmTextFitReport";
import { getStockRequestTextFitReport } from "../../../src/showcase/textFit/getStockRequestTextFitReport";
import { TextFitPreflightError } from "../../../src/showcase/textFit/TextFitPreflightError";
import { storyboardSchema } from "../../../src/storyboard/schema/storyboardSchema/storyboardSchema";
import { readPlanStructure } from "../../lib/planHelpers/planHelpers";
import { renderMotionRequests } from "../../motion/renderMotionRequests";
import { makeCaptionFilesFromRequest } from "../../showcase/makeCaptionFilesFromRequest/makeCaptionFilesFromRequest";
import { renderFilm } from "../../showcase/renderFilm";
import { ShowcaseFilms } from "../../showcase/ShowcaseFilms/ShowcaseFilms";
import { loadVideoThemeSnapshot } from "../../videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot";
import { preview } from "../preview/preview";
import { runPictureRender } from "../render/runPictureRender";
import { validate } from "../validate";
import type { Film } from "../../../src/showcase/showcase.types";
import type { FilmTextFitIssue } from "../../../src/showcase/textFit/filmTextFit.types";
import type { Storyboard } from "../../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { MotionRequest } from "../../MotionRequests/MotionRequests";

const OVERFLOWING_CHOICE_PATCH =
  // Fixture JSON body is known to contain options.theme.patch.
  (
    JSON.parse(OVERFLOW_EXPORT_BODY) as {
      options: { theme: { patch: Record<string, unknown> } };
    }
  ).options.theme.patch;

function _pickDiagnostic(issue: Readonly<FilmTextFitIssue>): {
  item: string;
  field: string;
  slotId: string;
  tokenPath: string;
} {
  return {
    item: issue.item,
    field: issue.field,
    slotId: issue.slotId,
    tokenPath: issue.tokenPath,
  };
}

async function _capturePreflightError(
  action: () => Promise<unknown>,
): Promise<TextFitPreflightError> {
  try {
    await action();
  } catch (error) {
    assert.ok(
      error instanceof TextFitPreflightError,
      `Expected TextFitPreflightError, got ${String(error)}`,
    );
    return error;
  }
  assert.fail("Expected TextFitPreflightError, but action succeeded");
}

function _makeFailingEntryActions(
  options: Readonly<{
    plan: Storyboard;
    film: Film;
    theme: VideoThemeSnapshot;
  }>,
): Array<() => Promise<unknown>> {
  const { plan, film, theme } = options;
  return [
    () => {
      return validate({ plan, workspace: "/nonexistent", theme });
    },
    () => {
      return preview({
        plan,
        filename: "/none.json",
        workspace: "/none",
        theme,
      });
    },
    () => {
      return runPictureRender({
        plan,
        directory: "/none",
        props: "/none.json",
        publicDir: "/none",
        theme,
      });
    },
    () => {
      return renderFilm({ film, id: "preflight-block", progress: () => {} });
    },
  ];
}

test("CLI validate, preview, direct render, showcase render, and caption requests report the same overflowing nested slot before rendering", async () => {
  const plan = makeMixedStoryboardPlan();
  const theme = makeChoiceTestTheme(28);
  const film = makeMixedStoryboardFilm({ plan, theme });
  const expected = {
    item: "mixed-preflight-fixture",
    field: "shots.0.props.input.branches.0.condition",
    slotId: "branches.0.condition",
    tokenPath: "text.graphic.choice",
  };
  const errors = await Promise.all(
    _makeFailingEntryActions({ plan, film, theme }).map(_capturePreflightError),
  );
  const captionResult = await makeCaptionFilesFromRequest({
    id: plan.id,
    options: {},
    load: async () => {
      return film;
    },
  });
  assert.equal(captionResult.status, 400);
  assert.ok(captionResult.report);
  errors.forEach((error) => {
    assert.deepEqual(_pickDiagnostic(error.issues[0]), expected);
  });
  assert.deepEqual(_pickDiagnostic(captionResult.report.issues[0]), expected);
});

test("under a fitting theme, validate, film report, and caption request return identical wrapped lines and caption band", async () => {
  const plan = makeMixedStoryboardPlan();
  const theme = makeChoiceTestTheme(11);
  const film = makeMixedStoryboardFilm({ plan, theme });
  const validateReport = await validate({
    plan,
    workspace: "/nonexistent",
    theme,
  });
  const filmReport = getFilmTextFitReport({ film });
  const captionResult = await makeCaptionFilesFromRequest({
    id: plan.id,
    options: {},
    load: async () => {
      return film;
    },
  });
  assert.equal(captionResult.status, 200);
  assert.equal(validateReport.captionBand, filmReport.captionBand);
  assert.equal(validateReport.captionBand, captionResult.fitReport.captionBand);
  assert.deepEqual(validateReport.captions, filmReport.captions);
  assert.deepEqual(validateReport.captions, captionResult.fitReport.captions);
  const slotKey = "shot:0:shot-fork:stock:decision-fork::branches.0.condition";
  assert.deepEqual(
    validateReport.layouts[slotKey],
    filmReport.layouts[slotKey],
  );
  assert.deepEqual(
    validateReport.layouts[slotKey],
    captionResult.fitReport.layouts[slotKey],
  );
  assert.match(captionResult.files.transcript, /concise narration line/);
});

test("standalone stock render preflight rejects an overflowing request before staging or rendering", async () => {
  const theme = makeChoiceTestTheme(28);
  const request: MotionRequest["request"] = {
    preset: "decision-fork",
    schemaVersion: 1,
    input: OVERFLOW_FORK_INPUT,
  };
  const directReport = getStockRequestTextFitReport({ request, theme });
  const renderError = await _capturePreflightError(() => {
    return renderMotionRequests([
      {
        // Preflight only reads entry id and loopFrames before rejecting; the
        // remaining registry fields are never reached on this early error path.
        entry: {
          id: "decision-fork",
          loopFrames: 180,
        } as MotionRequest["entry"],
        request,
        sourceHash: "rev-stock",
        theme,
      },
    ]);
  });
  assert.equal(directReport.ok, false);
  assert.deepEqual(
    _pickDiagnostic(renderError.issues[0]),
    _pickDiagnostic(directReport.issues[0]),
  );
});

test("structural plan loading and themed validate accept copy fitting a narrower curated theme without an Arial gate", async () => {
  const basePlan = makeMixedStoryboardPlan();
  const rawPlan: Storyboard = {
    ...basePlan,
    width: 1280,
    height: 810,
    delivery: { width: 1280, height: 810 },
    narration: [
      {
        id: "cue-1",
        shotId: "shot-fork",
        startFrame: 10,
        endFrame: 120,
        text: "A clear caption cue that wraps cleanly into two lines in Classic yet leaves enough scene height under a compact twenty-eight pixel curated face.",
      },
    ],
  };
  assert.equal(storyboardSchema.safeParse(rawPlan).success, false);
  const directory = mkdtempSync(join(tmpdir(), "ava-preflight-"));
  const filePath = join(directory, "plan.json");
  try {
    writeFileSync(filePath, JSON.stringify(rawPlan), "utf8");
    const parsed = await readPlanStructure(filePath);
    const report = await validate({
      plan: parsed,
      workspace: "/nonexistent",
      theme: makeCompactCaptionTestTheme(),
    });
    assert.equal(report.ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CLI validate still rejects non-text semantic storyboard violations under a fitting theme", async () => {
  const basePlan = makeMixedStoryboardPlan();
  const duplicateShotPlan: Storyboard = {
    ...basePlan,
    shots: [basePlan.shots[0], { ...basePlan.shots[0] }],
  };
  await assert.rejects(
    validate({
      plan: duplicateShotPlan,
      workspace: "/nonexistent",
      theme: makeChoiceTestTheme(11),
    }),
    /Shot IDs must be unique/,
  );
});

test("showcase server rejects client-supplied valid flags on draft requests", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        valid: true,
        theme: { id: "classic", patch: OVERFLOWING_CHOICE_PATCH },
      },
    }),
  );
});

test("showcase server independently rejects overflowing draft patches with TextFitPreflightError", async () => {
  const error = await _capturePreflightError(() => {
    return ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: { theme: { id: "classic", patch: OVERFLOWING_CHOICE_PATCH } },
    });
  });
  assert.equal(error.report.item, "stock-decision-fork");
  assert.equal(error.issues[0].tokenPath, "text.graphic.choice");
});

test("CLI validate reports an overlong stage heading under a Studio theme at shots.0.props.title", async () => {
  const plan: Storyboard = {
    ...makeMixedStoryboardPlan(),
    id: "heading-preflight-fixture",
    captions: false,
    narration: [],
    shots: [
      {
        id: "shot-heading",
        scene: "typography",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: { title: "W".repeat(70), lines: ["Hello world"] },
      },
    ],
  };
  const theme = await loadVideoThemeSnapshot({
    request: { id: "inter-studio" },
  });
  const error = await _capturePreflightError(() => {
    return validate({ plan, workspace: "/nonexistent", theme });
  });
  assert.deepEqual(_pickDiagnostic(error.issues[0]), {
    item: "heading-preflight-fixture",
    field: "shots.0.props.title",
    slotId: "heading",
    tokenPath: "text.stage.sceneHeading",
  });
  assert.match(
    error.message,
    /heading-preflight-fixture: shots\.0\.props\.title \(heading, text\.stage\.sceneHeading\): Text cannot fit legibly/,
  );
});

test("CLI validate refuses a race counter no size fits under a Studio theme at its own field", async () => {
  const window = { kind: "image", src: "media/a.png" } as const;
  const plan: Storyboard = {
    ...makeMixedStoryboardPlan(),
    id: "counter-preflight-fixture",
    captions: false,
    narration: [],
    shots: [
      {
        id: "shot-pair",
        scene: "tilted-window",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: {
          layout: "pair",
          pair: [
            {
              label: "Left",
              window,
              counter: {
                from: 0,
                to: 1e20,
                precision: 3,
                startFrame: 0,
                endFrame: 30,
              },
            },
            {
              label: "Right",
              window,
              counter: { from: 0, to: 20, startFrame: 0, endFrame: 30 },
            },
          ],
        },
      },
    ],
  };
  const theme = await loadVideoThemeSnapshot({
    request: { id: "inter-studio" },
  });
  const error = await _capturePreflightError(() => {
    return validate({ plan, workspace: "/nonexistent", theme });
  });
  assert.deepEqual(error.issues.map(_pickDiagnostic), [
    {
      item: "counter-preflight-fixture",
      field: "shots.0.props.pair.0.counter",
      slotId: "tilted-window.pair.0",
      tokenPath: "text.stage.windowHeadline",
    },
  ]);
});
