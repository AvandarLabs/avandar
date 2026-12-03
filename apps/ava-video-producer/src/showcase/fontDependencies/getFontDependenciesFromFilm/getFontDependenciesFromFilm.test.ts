import assert from "node:assert/strict";
import test from "node:test";
/**
 * Behavioral tests for deterministic scoped font dependency extraction across
 * nested preset overrides, registry order, role swaps, captions, and helpers.
 */
import { propEq } from "@avandar/utils";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { CuratedFontInstances } from "../../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getFontDependenciesFromFilmWithRegistry } from "../filmFontDependencyHelpers";
import { getFontDependenciesFromFilm } from "./getFontDependenciesFromFilm";
import type {
  VideoThemeDocument,
  VideoThemePatch,
} from "../../../videoTheme/videoTheme.types";
import type { Film } from "../../showcase.types";

const PRIMARY_400 = {
  family: "$atomic.fontFamily.primary",
  weight: "$atomic.fontWeight.regular",
};
const PRIMARY_700 = {
  family: "$atomic.fontFamily.primary",
  weight: "$atomic.fontWeight.bold",
};
const CODE_400 = {
  family: "$atomic.fontFamily.code",
  weight: "$atomic.fontWeight.regular",
};

function _makeRolePatch(
  options: Readonly<{
    atomic?: Record<string, unknown>;
    graphic?: Record<string, unknown>;
    stage?: Record<string, unknown>;
  }>,
): VideoThemePatch {
  const text = {
    ...(options.graphic ? { graphic: options.graphic } : {}),
    ...(options.stage ? { stage: options.stage } : {}),
  };
  return {
    other: {
      video: {
        ...(options.atomic ? { atomic: options.atomic } : {}),
        ...(Object.keys(text).length > 0 ? { semantic: { text } } : {}),
      },
    },
  };
}

function _makeSnapshot(
  overrides: VideoThemeDocument["overrides"] = {},
): VideoThemeSnapshot {
  const document: VideoThemeDocument = {
    schemaVersion: 1,
    id: "studio-test",
    label: "Studio Test",
    extends: "classic",
    ..._makeRolePatch({
      atomic: {
        fontFamily: { primary: "figtreeStudio", code: "jetbrainsMono" },
        fontWeight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
      },
      graphic: { display: PRIMARY_400, data: PRIMARY_400, body: PRIMARY_400 },
      stage: {
        title: PRIMARY_700,
        kicker: CODE_400,
        caption: { ...PRIMARY_400, weight: "$atomic.fontWeight.medium" },
        appBody: PRIMARY_400,
        command: CODE_400,
      },
    }),
    overrides,
  };
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([document]),
    themeId: "studio-test",
  });
}

const NESTED_PLAN: NonNullable<Film["plan"]> = {
  version: 1,
  id: "nested-demo",
  title: "Nested Demo",
  description: "Test storyboard with nested stock shot.",
  sourceNotes: ["Nested stock shot storyboard fixture"],
  purpose: "standalone",
  fps: 30,
  width: 1600,
  height: 1000,
  delivery: { width: 1536, height: 960 },
  captions: true,
  shots: [
    {
      id: "intro",
      scene: "title",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: { name: "Demo", kicker: "Check" },
    },
    {
      id: "pipeline-shot",
      scene: "stock",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: {
        preset: "data-pipeline",
        schemaVersion: 1,
        input: stockContracts["data-pipeline"].defaultInput,
      },
    },
  ],
  narration: [
    {
      id: "cue-1",
      shotId: "intro",
      startFrame: 0,
      endFrame: 60,
      text: "Caption text.",
    },
  ],
  soundEffects: [],
};

const BASE_FILM = {
  frames: 180,
  fps: 30,
  width: 1600,
  height: 1000,
  delivery: { width: 1536, height: 960 },
};

function _makeStoryboardWithStock(
  options: Readonly<{ theme?: Film["theme"]; showCaptions?: boolean }> = {},
): Film {
  return {
    ...BASE_FILM,
    id: "nested-demo",
    kind: "storyboard",
    source: "apps/ava-video-producer/storyboards/nested-demo.json",
    loop: false,
    showCaptions: options.showCaptions ?? true,
    theme: options.theme,
    plan: NESTED_PLAN,
  };
}

function _makeTitleStudy(theme?: Film["theme"]): Film {
  return {
    ...BASE_FILM,
    id: "title-study",
    kind: "title-study",
    source: "apps/ava-video-producer/src/compositions/TitleStudy.tsx",
    loop: true,
    showCaptions: false,
    theme,
  };
}

test("nested preset weight change preserves top-level themeHash while changing signature and assets", () => {
  const regular = _makeRolePatch({
    graphic: { display: { weight: "$atomic.fontWeight.regular" } },
  });
  const semibold = _makeRolePatch({
    graphic: { display: { weight: "$atomic.fontWeight.semibold" } },
  });
  const firstDeps = getFontDependenciesFromFilm(
    _makeStoryboardWithStock({
      theme: _makeSnapshot({ "data-pipeline": regular }),
    }),
  );
  const secondDeps = getFontDependenciesFromFilm(
    _makeStoryboardWithStock({
      theme: _makeSnapshot({ "data-pipeline": semibold }),
    }),
  );
  const topHash = (patch: VideoThemePatch): string => {
    return VideoThemeSnapshots.toResolvedTheme({
      snapshot: _makeSnapshot({ "data-pipeline": patch }),
      overrideIds: ["nested-demo"],
    }).hash;
  };
  const has600 = (deps: typeof firstDeps): boolean => {
    return deps.assets.some((asset) => {
      return asset.fontId === "figtreeStudio" && asset.instanceId === "600";
    });
  };
  assert.equal(topHash(regular), topHash(semibold));
  assert.notEqual(firstDeps.filmFontSignature, secondDeps.filmFontSignature);
  assert.deepEqual([has600(firstDeps), has600(secondDeps)], [false, true]);
});

test("reversing registry and override key order yields identical signature and sorted assets", () => {
  const display = _makeRolePatch({
    graphic: { display: { weight: "$atomic.fontWeight.semibold" } },
  });
  const other = _makeRolePatch({ atomic: { swatch: { cyan: "#00ffaa" } } });
  const forward = _makeStoryboardWithStock({
    theme: _makeSnapshot({ "data-pipeline": display, "other-item": other }),
  });
  const reversed = _makeStoryboardWithStock({
    theme: _makeSnapshot({ "other-item": other, "data-pipeline": display }),
  });
  // Object.fromEntries widens types: cast keeps the reversed registry shape.
  const reversedRegistry = Object.fromEntries(
    Object.entries(VIDEO_FONT_REGISTRY).reverse(),
  ) as typeof VIDEO_FONT_REGISTRY;
  const firstDeps = getFontDependenciesFromFilm(forward);
  const secondDeps = getFontDependenciesFromFilmWithRegistry({
    film: reversed,
    registry: reversedRegistry,
    curatedInstances: [...CuratedFontInstances.all].reverse(),
  });
  assert.equal(firstDeps.filmFontSignature, secondDeps.filmFontSignature);
  assert.deepEqual(firstDeps.assets, secondDeps.assets);
  assert.deepEqual(firstDeps.bindings, secondDeps.bindings);
});

test("swapping scoped role bindings with identical font files changes filmFontSignature", () => {
  const makeTitleDeps = (stage: Record<string, unknown>) => {
    return getFontDependenciesFromFilm(
      _makeTitleStudy(
        _makeSnapshot({ "title-study": _makeRolePatch({ stage }) }),
      ),
    );
  };
  const first = makeTitleDeps({ title: PRIMARY_700, kicker: CODE_400 });
  const swapped = makeTitleDeps({ title: CODE_400, kicker: PRIMARY_700 });
  assert.deepEqual(first.assets, swapped.assets);
  assert.notEqual(first.filmFontSignature, swapped.filmFontSignature);
});

test("toggling showCaptions adds or removes the caption font binding", () => {
  const theme = _makeSnapshot();
  const withCaptions = getFontDependenciesFromFilm(
    _makeStoryboardWithStock({ theme, showCaptions: true }),
  );
  const withoutCaptions = getFontDependenciesFromFilm(
    _makeStoryboardWithStock({ theme, showCaptions: false }),
  );
  const hasCaptions = (deps: typeof withCaptions) => {
    return deps.bindings.some(propEq("scopePath", "captions"));
  };
  assert.deepEqual(
    [hasCaptions(withCaptions), hasCaptions(withoutCaptions)],
    [true, false],
  );
  assert.notEqual(
    withCaptions.filmFontSignature,
    withoutCaptions.filmFontSignature,
  );
});

test("helper films resolve overrides under film.helper for command and appBody roles", () => {
  const theme = _makeSnapshot({
    "curve-out": _makeRolePatch({
      stage: {
        command: { weight: "$atomic.fontWeight.bold" },
        appBody: { weight: "$atomic.fontWeight.medium" },
      },
    }),
  });
  const deps = getFontDependenciesFromFilm({
    ...BASE_FILM,
    id: "helper-curve-out",
    kind: "helper",
    helper: "curve-out",
    assets: [],
    source: "apps/ava-video-producer/src/motion.ts",
    loop: true,
    showCaptions: false,
    theme,
  });
  const command = deps.bindings.find(propEq("rolePath", "text.stage.command"));
  const appBody = deps.bindings.find(propEq("rolePath", "text.stage.appBody"));
  assert.deepEqual(
    [command?.overrideIds, command?.fontId, command?.instanceId],
    [["curve-out"], "jetbrainsMono", "700"],
  );
  assert.deepEqual(
    [appBody?.overrideIds, appBody?.fontId, appBody?.instanceId],
    [["curve-out"], "figtreeStudio", "500"],
  );
});
