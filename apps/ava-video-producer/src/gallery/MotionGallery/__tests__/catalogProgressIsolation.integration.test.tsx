import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const globals = globalThis as typeof globalThis & {
  catalogTestUpdate?: (snapshot: object) => void;
  catalogTestEditorRenders?: number;
  catalogTestProgress?: number[];
};

/** Modules replaced by a fixed source, matched by a part of their URL. */
const MODULE_STUBS: ReadonlyArray<{ urlPart: string; source: string }> = [
  {
    urlPart: "/createCatalogWorkerRunner.",
    source: `
      export function createCatalogWorkerRunner({ onUpdate }) {
        globalThis.catalogTestUpdate = onUpdate;
        return { cancel() {}, start({ revision }) {
          return { revision, total: 4, checked: 0, pending: 4, failed: 0,
            failedIds: [], failedExamples: [], isComplete: false };
        } };
      }`,
  },
  {
    urlPart: "/makeCatalogFitFixturesFromContracts.",
    source:
      "export function makeCatalogFitFixturesFromContracts() { return []; }",
  },
  {
    urlPart: "/catalogFixtureHelpers.",
    source: "export function getCatalogFailuresFromFixtures() { return []; }",
  },
  {
    urlPart: "/makeVideoThemeLibraryFromDocuments.",
    source: "export const BUILT_IN_VIDEO_THEMES = new Map();",
  },
  {
    urlPart: "/DraftThemeResolution.",
    source:
      'export const DraftThemeResolution = { makeDraftThemeResultFromDraft() { return { ok: true, theme: { hash: "hash" } }; } };',
  },
  {
    urlPart: "/ThemeDrafts.",
    source:
      "export const ThemeDrafts = { isThemeDraftEmpty() { return true; } };",
  },
  {
    urlPart: "/useGalleryVideoTheme.",
    source:
      'const value = { galleryTheme: { semantic: { color: { accent: "red", ground: "white" } } }, library: {}, themeId: "theme", draft: { overrides: {} }, validDraft: { overrides: {} }, hasIssues: false }; export function useGalleryVideoTheme() { return value; }',
  },
  {
    urlPart: "/useMotionGalleryState.",
    source:
      "const state = { saved: [], selected: undefined }; export function useMotionGalleryState() { return state; }",
  },
  {
    urlPart: "/MotionLibraryPreview.",
    source: `import React from "react"; import { VideoThemeEditor } from "../../../videoThemeEditor/VideoThemeEditor/VideoThemeEditor"; export function MotionLibraryPreview() { return React.createElement(VideoThemeEditor); }`,
  },
  {
    urlPart: "/VideoThemeEditor/VideoThemeEditor.",
    source:
      "export function VideoThemeEditor() { globalThis.catalogTestEditorRenders++; return null; }",
  },
  {
    urlPart: "/MotionCollection/MotionCollection.",
    source:
      "export function MotionCollection({ catalogReport }) { globalThis.catalogTestProgress.push(catalogReport.checked); return null; }",
  },
];

/** Components the page renders that this test replaces with nothing. */
const EMPTY_COMPONENTS = [
  "AtlasSections",
  "GalleryHeader",
  "MotionNotice",
  "ReferenceTray",
  "GalleryIntroduction",
  "GalleryNavigation",
  "MotionLibraryFooter",
] as const;

function _getStubSource(url: string): string | undefined {
  if (url.endsWith(".css")) {
    return "export default {}";
  }
  const stub = MODULE_STUBS.find(({ urlPart }) => {
    return url.includes(urlPart);
  });
  if (stub) {
    return stub.source;
  }
  const componentName = EMPTY_COMPONENTS.find((name) => {
    return url.includes(`/${name}.`) || url.includes(`/${name}/${name}.`);
  });
  return componentName
    ? `export function ${componentName}() { return null; }`
    : undefined;
}

const hooks = registerHooks({
  load(url, context, nextLoad) {
    const source = _getStubSource(url);
    return source === undefined
      ? nextLoad(url, context)
      : { format: "module", shortCircuit: true, source };
  },
});

test.after(() => {
  return hooks.deregister();
});

test("catalog progress leaves the preview token editor unrendered", async () => {
  const { MotionLibrary } = await import("../MotionLibrary/MotionLibrary");
  const dom = new JSDOM("<div id=root></div>");
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  globals.catalogTestEditorRenders = 0;
  globals.catalogTestProgress = [];
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await act(async () => {
      root.render(<MotionLibrary />);
    });
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 300);
      });
    });
    assert.ok(globals.catalogTestUpdate);
    // Each progress update must settle before the next one is sent.
    for (const checked of [1, 2, 3]) {
      await act(async () => {
        globals.catalogTestUpdate!({
          revision: "theme:hash:0:[]",
          total: 4,
          checked,
          pending: 4 - checked,
          failed: 0,
          failedIds: [],
          failedExamples: [],
          isComplete: false,
        });
      });
    }
    assert.deepEqual(globals.catalogTestProgress?.slice(-3), [1, 2, 3]);
    assert.equal(globals.catalogTestEditorRenders, 1);
  } finally {
    await act(async () => {
      return root.unmount();
    });
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      IS_REACT_ACT_ENVIRONMENT: undefined,
    });
    delete globals.catalogTestUpdate;
    delete globals.catalogTestEditorRenders;
    delete globals.catalogTestProgress;
    dom.window.close();
  }
});
