/**
 * Cross-entry-point preflight tests proving CLI validation, preview, direct
 * rendering, stock motion rendering, showcase export preparation, and caption
 * requests share one fit report and never trust client validity flags.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getFontDependenciesFromFilm } from "../../src/showcase/fontDependencies/getFontDependenciesFromFilm";
import {
  makeChoiceTestTheme,
  OVERFLOW_EXPORT_BODY,
} from "../../src/showcase/textFit/__tests__/filmTextFit.fixtures";
import { getFilmTextFitReport } from "../../src/showcase/textFit/getFilmTextFitReport";
import { getStockRequestTextFitReport } from "../../src/showcase/textFit/getStockRequestTextFitReport";
import { TextFitPreflightError } from "../../src/showcase/textFit/TextFitPreflightError";
import { DECISION_FORK_DEFAULT_INPUT } from "../../src/stock/presets/DecisionFork/DecisionFork.fixtures";
import { renderMotionRequests } from "../motion/renderMotionRequests";
import { makeCaptionFilesFromRequest } from "../showcase/makeCaptionFilesFromRequest/makeCaptionFilesFromRequest";
import { renderFilm } from "../showcase/renderFilm";
import { ShowcaseFilms } from "../showcase/ShowcaseFilms/ShowcaseFilms";
import { preview } from "./preview/preview";
import { runPictureRender } from "./render/runPictureRender";
import { validate } from "./validate";
import type { Film } from "../../src/showcase/showcase.types";
import type { FilmTextFitIssue } from "../../src/showcase/textFit/filmTextFit.types";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { MotionRequest } from "../MotionRequests/MotionRequests";

const OVERFLOW_FORK_INPUT = {
  ...DECISION_FORK_DEFAULT_INPUT,
  branches: [
    {
      id: "rough",
      condition: "OverflowingConditionWord",
      outcome: "Idea notebook",
    },
    ...DECISION_FORK_DEFAULT_INPUT.branches.slice(1),
  ],
};

const OVERFLOWING_CHOICE_PATCH = (
  JSON.parse(OVERFLOW_EXPORT_BODY) as {
    options: { theme: { patch: Record<string, unknown> } };
  }
).options.theme.patch;

function _makeMixedPlan(): Storyboard {
  return {
    version: 1,
    id: "mixed-preflight-fixture",
    title: "Mixed Preflight Fixture",
    description: "Valid transport fields with one nested decision-fork shot.",
    sourceNotes: ["Synthetic mixed fixture for themed text preflight."],
    purpose: "standalone",
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1536, height: 960 },
    captions: true,
    shots: [
      {
        id: "shot-fork",
        scene: "stock",
        durationInFrames: 180,
        transitionInFrames: 0,
        props: {
          preset: "decision-fork",
          schemaVersion: 1,
          input: OVERFLOW_FORK_INPUT,
        },
      },
    ],
    narration: [
      {
        id: "cue-1",
        shotId: "shot-fork",
        startFrame: 10,
        endFrame: 120,
        text: "A concise narration line that fits cleanly in the themed caption band.",
      },
    ],
    soundEffects: [],
  };
}

function _makeStoryboardFilm(
  options: Readonly<{ plan: Storyboard; theme: VideoThemeSnapshot }>,
): Film {
  const { plan, theme } = options;
  return {
    id: plan.id,
    kind: "storyboard",
    source: "apps/ava-video-producer/storyboards/mixed-preflight-fixture.json",
    frames: 180,
    fps: 30,
    width: plan.width,
    height: plan.height,
    delivery: plan.delivery,
    loop: false,
    showCaptions: true,
    plan,
    theme,
  };
}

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
  let caught: unknown;
  try {
    await action();
  } catch (error) {
    caught = error;
  }
  assert.ok(
    caught instanceof TextFitPreflightError,
    `Expected TextFitPreflightError, got ${String(caught)}`,
  );
  return caught;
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
  const plan = _makeMixedPlan();
  const theme = makeChoiceTestTheme(28);
  const film = _makeStoryboardFilm({ plan, theme });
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
  const plan = _makeMixedPlan();
  const theme = makeChoiceTestTheme(11);
  const film = _makeStoryboardFilm({ plan, theme });
  const validateReport = await validate({
    plan,
    workspace: "/nonexistent",
    theme,
    revision: "rev-1",
  });
  const filmReport = getFilmTextFitReport({ film, revision: "rev-1" });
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
  const directReport = getStockRequestTextFitReport({
    request,
    theme,
    revision: "rev-stock",
  });
  const renderError = await _capturePreflightError(() => {
    return renderMotionRequests([
      {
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

test("showcase server independently recomputes fit report and font signature and rejects client valid flags", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        valid: true,
        theme: { id: "classic", patch: OVERFLOWING_CHOICE_PATCH },
      },
    }),
  );
  const error = await _capturePreflightError(() => {
    return ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: { theme: { id: "classic", patch: OVERFLOWING_CHOICE_PATCH } },
    });
  });
  assert.equal(error.report.item, "stock-decision-fork");
  assert.equal(error.issues[0].tokenPath, "text.graphic.choice");
  const validFilm = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: { theme: { id: "classic" } },
  });
  assert.equal(
    getFilmTextFitReport({ film: validFilm, revision: "srv" })
      .filmFontSignature,
    getFontDependenciesFromFilm(validFilm).filmFontSignature,
  );
});
