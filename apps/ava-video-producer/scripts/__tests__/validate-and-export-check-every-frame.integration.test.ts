/** Validation and export reject failures between sampled frames. */
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test, type TestContext } from "node:test";
import {
  makeMixedStoryboardPlan,
  makeStubThemeStore,
} from "../../src/showcase/textFit/__tests__/filmTextFit.fixtures";
import { getFilmTextFitReport } from "../../src/showcase/textFit/getFilmTextFitReport";
import { getStoryboardTextFitReport } from "../../src/showcase/textFit/getStoryboardTextFitReport";
import { TextFitPreflightError } from "../../src/showcase/textFit/TextFitPreflightError";
import { stockContracts } from "../../src/stock/registry/stockContracts";
import { stockRenderers } from "../../src/stock/registry/stockRenderers/stockRenderers";
import { renderMotionRequests } from "../motion/renderMotionRequests";
import { MotionRequests } from "../MotionRequests/MotionRequests";
import { renderFilm } from "../showcase/renderFilm";
import { onApiRequest } from "../showcase/server/handleApiRequest";
import { validate } from "../video/validate";
import type { Film } from "../../src/showcase/showcase.types";
import type { StockRequest } from "../../src/stock/contracts/StockContract.types";
import type { IncomingMessage, ServerResponse } from "node:http";

const REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
} satisfies StockRequest;
const FILM = {
  id: "stock-metric-counter",
  kind: "stock",
  source: "stock",
  ...REQUEST,
  input: stockContracts["metric-counter"].defaultInput,
  frames: 180,
  fps: 30,
  width: 960,
  height: 600,
  delivery: { width: 960, height: 600 },
  loop: true,
  showCaptions: false,
} satisfies Film;

function _installFrameFailure(context: TestContext): void {
  const original = stockRenderers["metric-counter"];
  context.mock.method(
    stockRenderers,
    "metric-counter",
    (...args: Parameters<typeof original>) => {
      if (args[0].frame === 1) {
        throw new Error("frame one failure");
      }
      return original(...args);
    },
  );
}

function _assertAllFrameFailure(error: unknown): boolean {
  assert.ok(error instanceof TextFitPreflightError);
  assert.equal(error.report.frameCoverage, "all");
  assert.ok(
    error.issues.some((issue) => {
      return issue.message.includes("frame one failure");
    }),
  );
  return true;
}

function _plan() {
  const fixture = makeMixedStoryboardPlan();
  return {
    ...fixture,
    captions: false,
    narration: [],
    shots: [
      {
        id: "counter",
        scene: "stock" as const,
        durationInFrames: 180,
        transitionInFrames: 0,
        props: {
          ...REQUEST,
          input: stockContracts["metric-counter"].defaultInput,
        },
      },
    ],
  };
}

test("validate rejects a frame missed by sampled storyboard preflight", async (context) => {
  _installFrameFailure(context);
  const plan = _plan();
  assert.equal(getStoryboardTextFitReport({ plan }).ok, true);
  await assert.rejects(
    validate({ plan, workspace: process.cwd() }),
    _assertAllFrameFailure,
  );
});

test("motion request resolution rejects before returning a request", async (context) => {
  _installFrameFailure(context);
  assert.equal(getFilmTextFitReport({ film: FILM }).ok, true);
  await assert.rejects(
    MotionRequests.fromArgs({
      args: MotionRequests.parseArgs(["render", "metric-counter"]),
    }),
    _assertAllFrameFailure,
  );
});

test("motion rendering rejects before checking previews or starting a render", async (context) => {
  const requests = await MotionRequests.fromArgs({
    args: MotionRequests.parseArgs(["render", "metric-counter"]),
  });
  _installFrameFailure(context);
  const freshRequests = requests.map((item) => {
    return {
      ...item,
      theme: { ...item.theme },
    };
  });
  await assert.rejects(
    renderMotionRequests(freshRequests),
    _assertAllFrameFailure,
  );
});

test("showcase export rejects before enqueueing", async (context) => {
  _installFrameFailure(context);
  context.mock.method(console, "error", () => {});
  const incoming = Object.assign(
    Readable.from([JSON.stringify({ id: "stock-metric-counter" })]),
    {
      headers: { host: "localhost", origin: "http://localhost" },
      method: "POST",
    },
  );
  let status = 0;
  let body = "";
  const outgoing = {
    writeHead(code: number) {
      status = code;
      return this;
    },
    end(payload: string) {
      body = payload;
    },
  };
  await onApiRequest({
    request: incoming as unknown as IncomingMessage,
    response: outgoing as unknown as ServerResponse,
    pathname: "/api/exports",
    context: {
      themeStore: makeStubThemeStore(),
      jobs: {
        start: () => {
          assert.fail("must not enqueue");
        },
        get: () => {
          return undefined;
        },
        file: () => {
          return undefined;
        },
      },
      media: new Map(),
      getGeneration: () => {
        return 1;
      },
    },
  });
  assert.equal(status, 400);
  const result = JSON.parse(body);
  assert.equal(result.report.frameCoverage, "all");
  assert.ok(
    result.report.issues.some((issue: { message: string }) => {
      return issue.message.includes("frame one failure");
    }),
  );
});

test("showcase rendering rejects before rendering a film", async (context) => {
  _installFrameFailure(context);
  const previous = { ...process.env };
  context.after(() => {
    process.env = previous;
  });
  process.env.REMOTION_KEYS_FILE = "/nonexistent/coverage-test-keys";
  process.env.REMOTION_PUBLIC_KEY = "rm_pub_test";
  process.env.REMOTION_PRIVATE_KEY = "test-private-key";
  assert.equal(getFilmTextFitReport({ film: FILM }).ok, true);
  await assert.rejects(
    renderFilm({
      film: FILM,
      id: "coverage-test",
      progress: () => {
        return assert.fail("must not render");
      },
    }),
    _assertAllFrameFailure,
  );
});

test("film reports expose their effective coverage", () => {
  assert.equal(getFilmTextFitReport({ film: FILM }).frameCoverage, "sampled");
  assert.equal(
    getFilmTextFitReport({ film: FILM, frameCoverage: "all" }).frameCoverage,
    "all",
  );
});
