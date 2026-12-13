/**
 * The video and motion commands check text fit once, at their entry point.
 * An overflowing input stops each command before it stages anything, and no
 * later step renders a stock frame to check the same input again.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { makeMixedStoryboardPlan } from "../../src/showcase/textFit/__tests__/filmTextFit.fixtures";
import { TextFitPreflightError } from "../../src/showcase/textFit/TextFitPreflightError";
import { stockContracts } from "../../src/stock/registry/stockContracts";
import { stockRenderers } from "../../src/stock/registry/stockRenderers/stockRenderers";
import { createRealTempDirectory } from "../../tests/createRealTempDirectory";
import { LicenseFixtures } from "../../tests/LicenseFixtures";
import { previewMotionRequests } from "../motion/previewMotionRequests";
import { renderMotionRequests } from "../motion/renderMotionRequests";
import { runMotionCommand } from "../motion/runMotionCommand";
import { MotionRequests } from "../MotionRequests/MotionRequests";
import { runVideoCommand } from "../video/runVideoCommand";
import type { StockRequest } from "../../src/stock/contracts/StockContract.types";

const APP_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/**
 * Classic refuses this masked word as `word-overflow` at
 * `input.words.0.word` on every frame.
 */
const OVERFLOW_REQUEST = {
  preset: "word-reveal",
  schemaVersion: 1,
  input: {
    ...stockContracts["word-reveal"].defaultInput,
    words: [{ word: "WWWWWW", accented: false }],
  },
} satisfies StockRequest;

const FITTING_REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
  input: stockContracts["metric-counter"].defaultInput,
} satisfies StockRequest;

/**
 * Points the license guard at inert keys, as the license entry-point tests
 * do for their child processes, and restores the environment after the
 * test. Returns the temporary directory holding the keys and the test's
 * plans and inputs.
 */
async function _useInertLicense(context: TestContext): Promise<string> {
  const directory = await createRealTempDirectory("render-check-once-");
  const keysFile = path.join(directory, "inert.keys");
  await writeFile(keysFile, LicenseFixtures.makeFixtureFromDirectory());
  const previousEnvironment = process.env;
  process.env = LicenseFixtures.licenseTestEnvironment(keysFile);
  context.after(async () => {
    process.env = previousEnvironment;
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}

/**
 * Writes a one-shot stock storyboard with a fresh id, so nothing exists yet
 * under `out/<id>/`, and removes that folder after the test.
 */
async function _writeStockPlan(
  options: Readonly<{
    context: TestContext;
    directory: string;
    request: StockRequest;
  }>,
): Promise<{ filename: string; id: string }> {
  const { context, directory, request } = options;
  const id = `render-check-once-${randomUUID().slice(0, 8)}`;
  const filename = path.join(directory, `${id}.json`);
  await writeFile(
    filename,
    JSON.stringify({
      ...makeMixedStoryboardPlan(),
      id,
      captions: false,
      narration: [],
      shots: [
        {
          id: "shot-stock",
          scene: "stock",
          durationInFrames: 180,
          transitionInFrames: 0,
          props: request,
        },
      ],
    }),
  );
  context.after(async () => {
    await rm(path.join(APP_ROOT, "out", id), { recursive: true, force: true });
  });
  return { filename, id };
}

/** Accepts a preflight error whose first issue is the overflowing word. */
function _isWordOverflowAt(field: string): (error: unknown) => boolean {
  return (error) => {
    assert.ok(error instanceof TextFitPreflightError);
    assert.equal(error.issues[0].field, field);
    assert.equal(error.issues[0].reason, "word-overflow");
    return true;
  };
}

/** Counts every `metric-counter` frame a check or a drawing renders. */
function _countMetricCounterFrames(context: TestContext): { frames: number } {
  const counter = { frames: 0 };
  const original = stockRenderers["metric-counter"];
  context.mock.method(
    stockRenderers,
    "metric-counter",
    (...args: Parameters<typeof original>) => {
      counter.frames += 1;
      return original(...args);
    },
  );
  return counter;
}

/** Lists a directory's entries, or none when it does not exist. */
async function _listDirectory(directory: string): Promise<string[]> {
  try {
    return await readdir(directory);
  } catch (error) {
    if (
      !(error instanceof Error && "code" in error && error.code === "ENOENT")
    ) {
      throw error;
    }
    return [];
  }
}

test("video render stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename, id } = await _writeStockPlan({
    context,
    directory,
    request: OVERFLOW_REQUEST,
  });
  await assert.rejects(
    runVideoCommand(["render", filename]),
    _isWordOverflowAt("shots.0.props.input.words.0.word"),
  );
  assert.equal(existsSync(path.join(APP_ROOT, "out", id, "render")), false);
});

test("video preview stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename, id } = await _writeStockPlan({
    context,
    directory,
    request: OVERFLOW_REQUEST,
  });
  await assert.rejects(
    runVideoCommand(["preview", filename]),
    _isWordOverflowAt("shots.0.props.input.words.0.word"),
  );
  assert.equal(existsSync(path.join(APP_ROOT, "out", id, "preview")), false);
});

test("video render checks each stock frame once before requiring preview proof", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename } = await _writeStockPlan({
    context,
    directory,
    request: FITTING_REQUEST,
  });
  const counter = _countMetricCounterFrames(context);
  await assert.rejects(
    runVideoCommand(["render", filename]),
    /Run preview before render/,
  );
  assert.equal(counter.frames, 180);
});

test("motion render stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const inputFile = path.join(directory, "word-reveal-request.json");
  await writeFile(inputFile, JSON.stringify(OVERFLOW_REQUEST));
  const stageParent = path.join(APP_ROOT, "out/motion/render/word-reveal");
  const stagedBefore = await _listDirectory(stageParent);
  await assert.rejects(
    runMotionCommand(["render", "word-reveal", "--input", inputFile]),
    _isWordOverflowAt("input.words.0.word"),
  );
  assert.deepEqual(await _listDirectory(stageParent), stagedBefore);
});

test("motion preview renders no stock frame after its entry check", async (context) => {
  const counter = _countMetricCounterFrames(context);
  const requests = await MotionRequests.fromArgs({
    args: MotionRequests.parseArgs(["preview", "metric-counter"]),
  });
  assert.equal(counter.frames, 180);
  counter.frames = 0;
  // A stale source hash stops the preview at its first step after the entry
  // check, before anything is staged.
  await assert.rejects(
    previewMotionRequests(
      requests.map((motionRequest) => {
        return { ...motionRequest, sourceHash: "stale" };
      }),
    ),
    /Stock renderer changed during preview or render/,
  );
  assert.equal(counter.frames, 0);
});

test("motion render renders no stock frame after its entry check", async (context) => {
  const counter = _countMetricCounterFrames(context);
  const requests = await MotionRequests.fromArgs({
    args: MotionRequests.parseArgs(["render", "metric-counter"]),
  });
  assert.equal(counter.frames, 180);
  counter.frames = 0;
  // A copied theme keeps the stock fit cache from answering a repeat check,
  // and a stale source hash stops the render at its first step after the
  // entry check, before anything is staged.
  await assert.rejects(
    renderMotionRequests(
      requests.map((motionRequest) => {
        return {
          ...motionRequest,
          sourceHash: "stale",
          theme: { ...motionRequest.theme },
        };
      }),
    ),
    /Stock sources changed during request resolution/,
  );
  assert.equal(counter.frames, 0);
});
