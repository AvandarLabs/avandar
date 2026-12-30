/*
 * The background catalog report re-checks every built-in example after each
 * draft edit, whether the edit is theme-wide or scoped to one item. Only the
 * worker runner is replaced: it records the examples each pass starts with
 * and reports them all checked, so fixtures, drafts and theme resolution are
 * real.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
  type ThemeEditScope,
} from "../ThemeDrafts/ThemeDrafts";

type Props = { draft: ThemeDraft };

const globals = globalThis as typeof globalThis & {
  catalogPassStarts?: string[][];
};

/** Records each pass's example ids and reports the pass complete at once. */
const RECORDING_RUNNER_SOURCE = `
  export function createCatalogWorkerRunner() {
    return {
      cancel() {},
      getSnapshot() { return undefined; },
      getPendingJobCount() { return 0; },
      start({ revision, fixtures }) {
        globalThis.catalogPassStarts.push(fixtures.map((fixture) => fixture.id));
        return { revision, total: fixtures.length, checked: fixtures.length,
          pending: 0, failed: 0, failedIds: [], failedExamples: [],
          isComplete: true };
      },
    };
  }`;

const hooks = registerHooks({
  load: (url, context, nextLoad) => {
    return url.includes("/createCatalogWorkerRunner.")
      ? {
          format: "module",
          shortCircuit: true,
          source: RECORDING_RUNNER_SOURCE,
        }
      : nextLoad(url, context);
  },
});

test.after(() => {
  return hooks.deregister();
});

const { useCatalogFitReport } =
  await import("../catalogFitReport/useCatalogFitReport");

const LIBRARY = makeVideoThemeLibraryFromDocuments([]);
const MINT_ACCENT = "$atomic.swatch.mint";

// The first pass already runs on an edited draft, so the edit under test
// keeps the built-in theme's draft flag in the revision unchanged.
const FIRST_DRAFT: ThemeDraft = ThemeDrafts.setTokenInDraft({
  draft: EMPTY_THEME_DRAFT,
  scope: { kind: "item", itemId: "network-graph" },
  tokenPath: "color.accent",
  value: MINT_ACCENT,
});

function CatalogReportProbe({ draft }: Readonly<Props>): ReactNode {
  useCatalogFitReport({
    library: LIBRARY,
    themeId: "classic",
    draft,
    hasCapabilityIssues: false,
  });
  return null;
}

async function _waitPastDebounce(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 300);
    });
  });
}

/**
 * Renders the report for the first draft, applies one accent edit in `scope`,
 * and returns the example ids of every pass the runner started.
 */
async function _recordPassesAcrossEdit(
  scope: ThemeEditScope,
): Promise<string[][]> {
  const dom = new JSDOM("<div id=root></div>");
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const passStarts: string[][] = [];
  globals.catalogPassStarts = passStarts;
  const container = dom.window.document.getElementById("root");
  assert.ok(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(<CatalogReportProbe draft={FIRST_DRAFT} />);
    });
    await _waitPastDebounce();
    const edited = ThemeDrafts.setTokenInDraft({
      draft: FIRST_DRAFT,
      scope,
      tokenPath: "color.accent",
      value: MINT_ACCENT,
    });
    await act(async () => {
      root.render(<CatalogReportProbe draft={edited} />);
    });
    await _waitPastDebounce();
    return passStarts;
  } finally {
    await act(async () => {
      return root.unmount();
    });
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      IS_REACT_ACT_ENVIRONMENT: undefined,
    });
    delete globals.catalogPassStarts;
    dom.window.close();
  }
}

function _assertEveryExampleRechecked(passes: readonly string[][]): void {
  assert.equal(passes.length, 2);
  assert.deepEqual(passes[1], passes[0]);
  assert.deepEqual(
    new Set(
      passes[1]?.map((id) => {
        return id.split(":")[0];
      }),
    ),
    new Set(Object.keys(stockContracts)),
  );
}

test("an item override edit re-checks every built-in example", async () => {
  _assertEveryExampleRechecked(
    await _recordPassesAcrossEdit({ kind: "item", itemId: "decision-fork" }),
  );
});

test("a theme-scope edit re-checks every built-in example", async () => {
  _assertEveryExampleRechecked(
    await _recordPassesAcrossEdit({ kind: "theme" }),
  );
});
