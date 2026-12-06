/**
 * Integration tests covering effective paint context (`accent` prop override),
 * live browser playback refusal on overflowing themes, continuity nested stock
 * scopes, server `/api/exports` rejection, root-scope signature checks,
 * custom overrideIds forwarding, and normalized unparsed stock requests.
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { onApiRequest } from "../../../../scripts/showcase/server/handleApiRequest";
import { ShowcaseFilms } from "../../../../scripts/showcase/ShowcaseFilms/ShowcaseFilms";
import { exerciseBatch01Paint } from "../../../stock/__tests__/batch01Paint.fixtures";
import { DECISION_FORK_DEFAULT_INPUT } from "../../../stock/presets/DecisionFork/DecisionFork.fixtures";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  makeContinuityNestedFilm,
  makeThemePatch,
} from "../../__tests__/filmFontDependencies.fixtures";
import { getFontDependenciesFromFilm } from "../../fontDependencies/getFontDependenciesFromFilm/getFontDependenciesFromFilm";
import { GatedFilmStatus } from "../../GatedFilmStatus";
import { getFilmTextFitReport } from "../getFilmTextFitReport";
import { getStockRequestTextFitReport } from "../getStockRequestTextFitReport";
import { getStoryboardTextFitReport } from "../getStoryboardTextFitReport";
import {
  makeMixedStoryboardFilm,
  makeMixedStoryboardPlan,
  makeOverflowingDecisionForkFilm,
  makeStubThemeStore,
  OVERFLOW_EXPORT_BODY,
  sendLocalJsonPost,
} from "./filmTextFit.fixtures";
import {
  makeChoiceTestTheme,
  makeOverrideScopeTestTheme,
} from "./filmTextFit.themeFixtures";
import type { Film } from "../../showcase.types";

function _makeStubExportJobs(onStart: () => void): {
  start: () => never;
  get: () => undefined;
  file: () => undefined;
} {
  return {
    start: () => {
      onStart();
      throw new Error("should not start");
    },
    get: () => {
      return undefined;
    },
    file: () => {
      return undefined;
    },
  };
}

async function _withExportApiServer(
  options: Readonly<{
    onStart: () => void;
    action: (port: number) => Promise<void>;
  }>,
): Promise<void> {
  const jobs = _makeStubExportJobs(options.onStart);
  const server = createServer((request, response) => {
    void onApiRequest({
      request,
      response,
      pathname: request.url ?? "/",
      context: {
        themeStore: makeStubThemeStore(),
        jobs,
        media: new Map(),
        getGeneration: () => {
          return 1;
        },
      },
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await options.action(address.port);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
}

test("GatedFilmStatus renders an accessible fit alert for an overflowing themed film report", () => {
  const report = getFilmTextFitReport({
    film: makeOverflowingDecisionForkFilm(),
    revision: "rev-live",
  });
  assert.equal(report.ok, false);
  const markup = renderToStaticMarkup(
    createElement(GatedFilmStatus, {
      fitOk: report.ok,
      item: report.item,
      issues: report.issues,
      fontStatus: "ready",
    }),
  );
  assert.match(markup, /role="alert"/);
  assert.match(markup, /data-text-fit-error="true"/);
  assert.match(markup, /data-text-fit-item="stock-decision-fork"/);
  assert.match(markup, /data-text-fit-field="input\.branches\.0\.condition"/);
  assert.match(markup, /data-text-fit-slot="branches\.0\.condition"/);
  assert.match(markup, /data-text-fit-token="text\.graphic\.choice"/);
});

test("an explicit stock accent reaches the status label in preflight", () => {
  const themeAccent = "#ff550000";
  const requestAccent = "#ff5500";
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              color: { accent: themeAccent },
              text: { graphic: { footnote: { color: "$color.accent" } } },
            },
          },
        },
      },
    ],
  });
  const request = { preset: "status-cycle", schemaVersion: 1 } as const;
  const withoutAccent = getStockRequestTextFitReport({
    request,
    theme: snapshot,
  });
  const withOpaqueAccent = getStockRequestTextFitReport({
    request: { ...request, accent: requestAccent },
    theme: snapshot,
  });
  assert.equal(withoutAccent.ok, true, JSON.stringify(withoutAccent.issues));
  assert.equal(
    withOpaqueAccent.ok,
    true,
    JSON.stringify(withOpaqueAccent.issues),
  );
  const slotKey = "stock:status-cycle::displayCopy.runStatus";
  assert.equal(withoutAccent.layouts[slotKey]?.slot.role.color, themeAccent);
  assert.equal(
    withOpaqueAccent.layouts[slotKey]?.slot.role.color,
    requestAccent,
  );
});

test("Source Merge preflight and drawing distinguish transparent and opaque own chip strokes", () => {
  const preset = "source-merge";
  const input = stockContracts[preset].defaultInput;
  const sources = [
    { ...input.sources[0]!, name: "A", kind: "A" },
    { ...input.sources[1]!, name: "B", kind: "WWW" },
  ];
  const request = { preset, input: { ...input, sources } } as const;
  const textPatch = makeThemePatch({
    graphic: { pill: { family: "figtreeStudio", size: 13, lineHeight: 1.5 } },
  });
  const drawWithStrokeOpacity = (chipStrokeAlpha: number) => {
    return exerciseBatch01Paint(
      request,
      [
        textPatch,
        {
          components: {
            SourceMerge: {
              defaultProps: { chipStrokeWidth: 16, chipStrokeAlpha },
            },
          },
        },
      ],
      170,
      "figtree-studio",
    );
  };
  const transparent = drawWithStrokeOpacity(0);
  assert.equal(
    transparent.report.ok,
    true,
    JSON.stringify(transparent.report.issues),
  );
  const markup = transparent.draw();
  assert.match(markup, /<rect[^>]*stroke-opacity="0"[^>]*stroke-width="16"/u);
  assert.match(
    markup,
    /aria-label="WWW"[^>]*data-text-slot="sources\.1\.kind"/u,
  );
  const opaque = drawWithStrokeOpacity(1);
  assert.equal(opaque.report.ok, false);
  assert.partialDeepStrictEqual(opaque.report.issues, [
    {
      slotId: "sources.1.kind",
      field: "input.sources.1.kind",
      reason: "word-overflow",
    },
  ]);
  assert.throws(opaque.draw, /sources\.1\.kind: word-overflow/u);
});

test("Status Cycle names the run status when its own panel has rough geometry", () => {
  const request = { preset: "status-cycle" } as const;
  const result = exerciseBatch01Paint(
    request,
    [
      {
        other: {
          video: {
            semantic: {
              sketch: {
                box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
              },
              text: { graphic: { pill: { family: "courier" } } },
            },
          },
        },
      },
    ],
    150,
    "figtree-studio",
  );
  assert.equal(result.report.ok, false);
  assert.partialDeepStrictEqual(result.report.issues, [
    {
      slotId: "displayCopy.runStatus",
      field: "input.displayCopy.runStatus",
      reason: "unsupported-geometry",
    },
  ]);
  assert.throws(result.draw, /displayCopy\.runStatus: unsupported-geometry/u);
});

test("continuity nested composite diagrams report exact item, field, slot, and tokenPath on overflow", () => {
  const theme = VideoThemeSnapshots.addPatches({
    snapshot: makeChoiceTestTheme(28),
    patches: [makeThemePatch({ graphic: { question: { size: 120 } } })],
  });
  const base = makeContinuityNestedFilm(theme);
  const film: Film = {
    ...base,
    height: 840,
    delivery: { width: 1600, height: 840 },
    plan: {
      ...base.plan!,
      height: 840,
      delivery: { width: 1600, height: 840 },
    },
  };
  const report = getFilmTextFitReport({ film, revision: "cont-1" });
  assert.equal(report.ok, false);
  const issue = report.issues[0];
  assert.ok(issue);
  assert.equal(issue.item, "continuity-nested");
  const inputField = "shots.0.props.beats.1.content.diagrams.0.request.input";
  assert.equal(issue.field, `${inputField}.displayCopy.cohortTotal`);
  assert.equal(issue.slotId, "displayCopy.cohortTotal");
  assert.equal(issue.tokenPath, "text.graphic.question");
  assert.equal(issue.reason, "word-overflow");
});

test("ShowcaseFilms.load accepts matching theme.expectedTypographySignature at the effective root scope", async () => {
  const baseline = await ShowcaseFilms.load({ id: "stock-decision-fork" });
  const expected = VideoThemeSnapshots.toResolvedTheme({
    snapshot: baseline.theme,
    overrideIds: ["stock-decision-fork"],
  }).typographySignature;
  const matched = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: {
      theme: { id: "classic", expectedTypographySignature: expected },
    },
  });
  assert.equal(matched.theme?.expectedTypographySignature, expected);
});

test("ShowcaseFilms.load rejects a stale theme.expectedTypographySignature at the effective root scope", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        theme: { id: "classic", expectedTypographySignature: "stale-sig" },
      },
    }),
    /Stale typography signature/,
  );
});

test("getStoryboardTextFitReport hashes filmFontSignature using the supplied overrideIds scope", () => {
  const theme = makeOverrideScopeTestTheme();
  const plan = makeMixedStoryboardPlan();
  const defaultReport = getStoryboardTextFitReport({ plan, theme });
  const scopedReport = getStoryboardTextFitReport({
    plan,
    theme,
    overrideIds: ["custom-scope-id"],
  });
  const film = {
    ...makeMixedStoryboardFilm({ plan, theme }),
    id: "custom-scope-id",
  };
  assert.equal(
    scopedReport.filmFontSignature,
    getFontDependenciesFromFilm(film).filmFontSignature,
  );
  assert.notEqual(
    scopedReport.filmFontSignature,
    defaultReport.filmFontSignature,
  );
});

test("getStockRequestTextFitReport normalizes omitted stock input identically for fit layout and font signature", () => {
  const theme = makeChoiceTestTheme(11);
  const omittedInputReport = getStockRequestTextFitReport({
    request: { preset: "decision-fork", schemaVersion: 1 },
    theme,
  });
  const explicitInputReport = getStockRequestTextFitReport({
    request: {
      preset: "decision-fork",
      schemaVersion: 1,
      input: DECISION_FORK_DEFAULT_INPUT,
    },
    theme,
  });
  assert.equal(omittedInputReport.ok, true);
  assert.equal(
    omittedInputReport.filmFontSignature,
    explicitInputReport.filmFontSignature,
  );
  assert.deepEqual(omittedInputReport.layouts, explicitInputReport.layouts);
});

test("POST /api/exports rejects overflowing drafts with structured fit diagnostics and never starts a job", async () => {
  let started = false;
  await _withExportApiServer({
    onStart: () => {
      started = true;
    },
    action: async (port) => {
      const result = await sendLocalJsonPost({
        port,
        pathname: "/api/exports",
        body: OVERFLOW_EXPORT_BODY,
      });
      assert.equal(started, false);
      assert.equal(result.status, 400);
      const parsed = JSON.parse(result.body) as {
        report?: { item: string };
        issues?: Array<{ tokenPath: string }>;
      };
      assert.equal(parsed.report?.item, "stock-decision-fork");
      assert.equal(parsed.issues?.[0]?.tokenPath, "text.graphic.choice");
    },
  });
});
