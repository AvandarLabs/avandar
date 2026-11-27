/**
 * Integration tests covering effective paint context (`accent` prop override),
 * live browser playback refusal on overflowing themes, continuity nested stock
 * scopes, server `/api/exports` rejection, and expected typography signature
 * verification at root scope.
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { handleApiRequest } from "../../../../scripts/showcase/server/handleApiRequest";
import { ShowcaseFilms } from "../../../../scripts/showcase/ShowcaseFilms/ShowcaseFilms";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { makeContinuityNestedFilm } from "../../__tests__/filmFontDependencies.fixtures";
import { FilmTextFitGate } from "../FilmTextFitGate";
import { getFilmTextFitReport } from "../getFilmTextFitReport";
import { getStockRequestTextFitReport } from "../getStockRequestTextFitReport";
import {
  makeChoiceTestTheme,
  makeOverflowingDecisionForkFilm,
  makeTransparentAccentTestTheme,
  OVERFLOW_EXPORT_BODY,
  sendLocalJsonPost,
} from "./filmTextFit.fixtures";
import type { Film } from "../../showcase.types";

async function _withExportApiServer(
  onStart: () => void,
  action: (port: number) => Promise<void>,
): Promise<void> {
  const server = createServer((request, response) => {
    void handleApiRequest({
      request,
      response,
      pathname: request.url ?? "/",
      context: {
        themeStore: {} as never,
        jobs: {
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
        },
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
    await action(address.port);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
}

test("FilmTextFitGate refuses to mount playback and renders an accessible fit alert for an overflowing themed film", () => {
  const markup = renderToStaticMarkup(
    createElement(FilmTextFitGate, {
      film: makeOverflowingDecisionForkFilm(),
      revision: "rev-live",
      children: createElement("div", { "data-mounted-player": "true" }),
    }),
  );
  assert.doesNotMatch(markup, /data-mounted-player/);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /data-text-fit-error="true"/);
  assert.match(markup, /data-text-fit-item="stock-decision-fork"/);
  assert.match(markup, /data-text-fit-field="input\.branches\.0\.condition"/);
  assert.match(markup, /data-text-fit-slot="branches\.0\.condition"/);
  assert.match(markup, /data-text-fit-token="text\.graphic\.choice"/);
});

test("effective paint context applies explicit stock accent overrides before measuring registration clearance", () => {
  const snapshot = makeTransparentAccentTestTheme();
  const defaultInput =
    stockContracts["coordinate-frame-registration"].defaultInput;
  const registrationInput = {
    ...defaultInput,
    landmarks: [
      { ...defaultInput.landmarks[0], x: 5, y: 100 },
      ...defaultInput.landmarks.slice(1),
    ],
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
  };
  const withoutAccent = getStockRequestTextFitReport({
    request: {
      preset: "coordinate-frame-registration",
      schemaVersion: 1,
      input: registrationInput,
    },
    theme: snapshot,
  });
  const withOpaqueAccent = getStockRequestTextFitReport({
    request: {
      preset: "coordinate-frame-registration",
      schemaVersion: 1,
      input: registrationInput,
      accent: "#ff5500",
    },
    theme: snapshot,
  });
  const key = "stock:coordinate-frame-registration::landmarks.0.label";
  assert.equal(withoutAccent.ok, true);
  assert.equal(withOpaqueAccent.ok, true);
  assert.ok(
    (withOpaqueAccent.layouts[key]?.slot.availableBounds?.y ?? 0) >
      (withoutAccent.layouts[key]?.slot.availableBounds?.y ?? 0),
  );
});

test("continuity nested composite diagrams report exact item, field, slot, and tokenPath on overflow", () => {
  const base = makeContinuityNestedFilm(makeChoiceTestTheme(28));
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
  assert.equal(report.issues[0].item, "continuity-nested");
  assert.match(
    report.issues[0].field,
    /^shots\.0\.props\.beats\.1\.content\.diagrams\.0\.request\.input\./,
  );
  assert.equal(report.issues[0].tokenPath, "text.graphic.question");
});

test("ShowcaseFilms.load validates theme.expectedTypographySignature against the effective root scope", async () => {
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

test("POST /api/exports rejects overflowing drafts with structured fit diagnostics and never starts a job", async () => {
  let started = false;
  await _withExportApiServer(
    () => {
      started = true;
    },
    async (port) => {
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
  );
});
