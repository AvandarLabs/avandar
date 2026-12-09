import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  excludeUndefinedShallow,
  omit,
  propEq,
  valNotEq,
} from "@avandar/utils";
import { STARTER_VIDEO_THEME_ID } from "../../../src/compositions/StarterVideoTheme/makeStarterVideoThemeSourceFromItemId/makeStarterVideoThemeSourceFromItemId";
import { createContinuityPlanFromOptions } from "../../../src/continuity/continuityAppearance/continuityAppearance";
import { ContinuityThemePlans } from "../../../src/continuity/ContinuityThemePlans/ContinuityThemePlans";
import { CONTINUITY_CATALOG } from "../../../src/continuity/isSceneEntry";
import {
  HELPER_CANVAS,
  HelperFilmIds,
} from "../../../src/gallery/HelperGallery/HelperFilmIds";
import { assertTextFitReport } from "../../../src/showcase/textFit/assertTextFitReport";
import { getFilmTextFitReport } from "../../../src/showcase/textFit/getFilmTextFitReport";
import {
  makeStoryboardSchemaFromOptions,
  storyboardStructureSchema,
} from "../../../src/storyboard/schema/storyboardSchema/storyboardSchema";
import { StoryboardTimeline } from "../../../src/storyboard/schema/StoryboardTimeline";
import { VideoThemeSnapshots } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  buildStockContracts,
  type StockContractGeneration,
} from "../../stock/buildStockContracts/buildStockContracts";
import {
  type StockFingerprint,
  StockFingerprintModule,
} from "../../stock/StockFingerprintModule/StockFingerprintModule";
import { loadVideoThemeSnapshot } from "../../videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot";
import { ShowcaseFilmOptions, type FilmOptions } from "./ShowcaseFilmOptions";
import type { Film } from "../../../src/showcase/showcase.types";
/**
 * App location derived from this module, independent of the shell directory.
 */
export const appRoot: string = fileURLToPath(
  new URL("../../../", import.meta.url),
);
/** Only these authored plans may be served or rendered by the showcase. */
export const PLANS: Record<string, string> = {
  ...Object.fromEntries(
    CONTINUITY_CATALOG.map((entry) => {
      return [entry.id, entry.path];
    }),
  ),
  "avandar-home": "home",
  "scene-library": "library",
  "shot-vocabulary": "shot-vocabulary",
  "avandar-overview": "avandar-overview",
  "avandar-import": "import",
  "avandar-explorer": "explorer",
  "avandar-dashboards": "dashboards",
  "avandar-cases": "cases",
  "avandar-map": "map",
};
const stockGenerations: WeakMap<Film, StockContractGeneration> = new WeakMap<
  Film,
  StockContractGeneration
>();
/**
 * Retain the exact validators and defaults until an active export completes.
 */
function _retainFilmContracts(film: Readonly<Film>): () => Promise<void> {
  return stockGenerations.get(film)?.retain() ?? (async () => {});
}
/** Bind a frozen stock film to the exact sources that validated its content. */
async function _fingerprintStockFilm(
  film: Readonly<Film>,
): Promise<StockFingerprint> {
  const generation = stockGenerations.get(film);
  if (!generation) {
    throw new Error("Stock film requires a loaded contract generation");
  }
  return StockFingerprintModule.fromRequest({
    root: appRoot,
    request: film,
    expectedSourceHash: generation.sourceHash,
  });
}
function _freezeSnapshot<Value>(value: Value): Value {
  if (value && typeof value === "object") {
    Object.values(value).forEach((child) => {
      return _freezeSnapshot(child);
    });
    Object.freeze(value);
  }
  return value;
}
async function _sourceModuleUrl(relative: string) {
  const filename = path.join(appRoot, relative);
  const hash = createHash("sha256")
    .update(await fs.readFile(filename))
    .digest("hex");
  const url = pathToFileURL(filename);
  url.searchParams.set("source", hash);
  return url.href;
}
type FilmLoaderParameters = {
  id: string;
  options: FilmOptions;
  themesDirectory?: string;
};
/**
 * A helper preview at the Atlas canvas size. It accepts only a theme, and
 * renders in `classic` without one.
 */
async function _loadHelperFilm({
  id,
  options,
  themesDirectory,
}: Readonly<FilmLoaderParameters>): Promise<Film | undefined> {
  const helper = HelperFilmIds.getHelperFromFilmId(id);
  if (!helper) {
    return undefined;
  }
  if (Object.keys(options).some(valNotEq("theme"))) {
    throw new Error("Helper previews accept only a theme");
  }
  return {
    id,
    theme: await loadVideoThemeSnapshot({
      request: options.theme ?? { id: "classic" },
      options: { directory: themesDirectory, overrideIds: [helper.id] },
    }),
    kind: "helper",
    helper: helper.id,
    assets: helper.demo.assets ?? [],
    source: `apps/ava-video-producer/${helper.source}`,
    frames: helper.demo.frames,
    fps: 30,
    ...HELPER_CANVAS,
    delivery: HELPER_CANVAS,
    loop: true,
    showCaptions: false,
  };
}
/** Helper previews play live in the gallery and are never rendered to MP4. */
function _assertExportable(film: Readonly<Film>): void {
  if (film.kind === "helper") {
    throw new Error("Helper previews play live only");
  }
}
/**
 * The fixed compositions authored on the starter palette. They render in the
 * `starter` theme unless the viewer picks another.
 */
const STARTER_FILM_IDS: readonly string[] = ["title-study", "motion-lab"];
/** The fields every film shares, with the theme the film renders in. */
async function _loadBaseFilm({
  id,
  options,
  themesDirectory,
}: Readonly<FilmLoaderParameters>) {
  const defaultThemeId = STARTER_FILM_IDS.includes(id)
    ? STARTER_VIDEO_THEME_ID
    : "classic";
  return {
    theme: await loadVideoThemeSnapshot({
      request: options.theme ?? { id: defaultThemeId },
      options: { directory: themesDirectory, overrideIds: [id] },
    }),
    id,
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1536, height: 960 },
    loop: true,
    showCaptions: options.captions ?? true,
  };
}
type BaseFilm = Awaited<ReturnType<typeof _loadBaseFilm>>;
/** A stock film bound to the contract generation that validated its content. */
function _loadStockFilm({
  base,
  stock,
  contracts,
  options,
}: Readonly<{
  base: BaseFilm;
  stock: StockContractGeneration["STOCK_CATALOG"][number];
  contracts: StockContractGeneration;
  options: FilmOptions;
}>): Film {
  const { STOCK_FPS, stockRequestStructureSchema } = contracts;
  const film: Film = _freezeSnapshot({
    ...base,
    kind: "stock",
    ...stockRequestStructureSchema.parse({
      preset: stock.id,
      ...excludeUndefinedShallow(omit(options, ["captions", "theme"])),
    }),
    frames: stock.loopFrames,
    fps: STOCK_FPS,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    source: "apps/ava-video-producer/src/stock/StockGraphic/StockGraphic.tsx",
  });
  assertTextFitReport(
    getFilmTextFitReport({ film, revision: contracts.sourceHash }),
  );
  stockGenerations.set(film, contracts);
  return film;
}
/**
 * The title study or the motion lab, sized from the current composition timing.
 */
async function _loadCompositionFilm({
  base,
  id,
}: Readonly<{
  base: BaseFilm;
  id: "title-study" | "motion-lab";
}>): Promise<Film> {
  const timing: typeof import("../../../src/composition-timing") = await import(
    await _sourceModuleUrl("src/composition-timing.ts")
  );
  return {
    ...base,
    kind: id,
    frames:
      id === "title-study"
        ? timing.TITLE_STUDY_LEN
        : timing.MOTION_LAB_LEN + timing.TITLE_LEN,
    source: `apps/ava-video-producer/src/compositions/${id === "title-study" ? "TitleStudy" : "MotionLab"}.tsx`,
  };
}
type BuildStoryboardFilmOptions = {
  base: BaseFilm;
  id: string;
  source: string;
  configuredPlan: ReturnType<typeof storyboardStructureSchema.parse>;
};

function _buildAndVerifyStoryboardFilm({
  base,
  id,
  source,
  configuredPlan,
}: Readonly<BuildStoryboardFilmOptions>): Film {
  const film: Film = {
    ...base,
    kind: "storyboard",
    plan: configuredPlan,
    // The film keeps the authored plan; FilmComposition applies the theme,
    // whose camera preset can lengthen beats.
    frames: StoryboardTimeline.durationInFrames(
      ContinuityThemePlans.fromVideoThemeSnapshot({
        plan: configuredPlan,
        snapshot: base.theme,
        overrideIds: [id],
      }),
    ),
    fps: configuredPlan.fps,
    width: configuredPlan.width,
    height: configuredPlan.height,
    delivery: configuredPlan.delivery,
    loop: configuredPlan.purpose === "loop",
    source: `apps/ava-video-producer/${source}`,
  };
  assertTextFitReport(getFilmTextFitReport({ film, revision: source }));
  makeStoryboardSchemaFromOptions({
    themeSource: VideoThemeSnapshots.toSource({
      snapshot: base.theme,
      overrideIds: [id],
    }),
  }).parse(configuredPlan);
  return film;
}
/** A storyboard film, with a continuity film's options applied to its shots. */
async function _loadStoryboardFilm({
  base,
  id,
  options,
  isContinuity,
}: Readonly<{
  base: BaseFilm;
  id: string;
  options: FilmOptions;
  isContinuity: boolean;
}>): Promise<Film> {
  if (!Object.hasOwn(PLANS, id)) {
    throw new Error("Unknown showcase film");
  }
  const source = `storyboards/${PLANS[id]}.json`;
  const plan = storyboardStructureSchema.parse(
    JSON.parse(await fs.readFile(path.join(appRoot, source), "utf8")),
  );
  const configuredPlan = isContinuity
    ? createContinuityPlanFromOptions({
        plan,
        raw: ShowcaseFilmOptions.renderOptions(options),
      })
    : plan;
  return _buildAndVerifyStoryboardFilm({ base, id, source, configuredPlan });
}
/**
 * Read current authored inputs and reject unknown IDs or unsupported options.
 * Saved themes come from `themesDirectory` when given, for example a test's
 * private copy of `themes/`, and from the app's `themes/` otherwise.
 */
async function _loadFilm({
  id,
  rawOptions = {},
  themesDirectory,
}: Readonly<{
  id: string;
  rawOptions?: unknown;
  themesDirectory?: string;
}>): Promise<Film> {
  const options = ShowcaseFilmOptions.optionsSchema.parse(rawOptions);
  const helperFilm = await _loadHelperFilm({ id, options, themesDirectory });
  if (helperFilm) {
    return helperFilm;
  }
  const contracts = await buildStockContracts(appRoot);
  const stock = contracts.STOCK_CATALOG.find((entry) => {
    return `stock-${entry.id}` === id;
  });
  const isContinuity = CONTINUITY_CATALOG.some(propEq("id", id));
  ShowcaseFilmOptions.assertOptionsFit({
    options,
    isStock: Boolean(stock),
    isContinuity,
  });
  const base = await _loadBaseFilm({ id, options, themesDirectory });
  if (stock) {
    return _loadStockFilm({ base, stock, contracts, options });
  }
  return id === "title-study" || id === "motion-lab"
    ? _loadCompositionFilm({ base, id })
    : _loadStoryboardFilm({ base, id, options, isContinuity });
}
/** Related ShowcaseFilms operations. */
export const ShowcaseFilms = {
  /**
   * Read current authored inputs and reject unknown IDs or unsupported options.
   * Saved themes come from `themesDirectory` when given, for example a test's
   * private copy of `themes/`, and from the app's `themes/` otherwise.
   */
  load: _loadFilm,
  /**
   * Retain the exact validators and defaults until an active export completes.
   */
  retainContracts: _retainFilmContracts,
  /**
   * Bind a frozen stock film to the exact sources that validated its content.
   */
  getFingerprintFromFilm: _fingerprintStockFilm,
  /** Helper previews play live in the gallery and are never rendered to MP4. */
  assertExportable: _assertExportable,
} satisfies {
  load: typeof _loadFilm;
  retainContracts: typeof _retainFilmContracts;
  getFingerprintFromFilm: typeof _fingerprintStockFilm;
  assertExportable: typeof _assertExportable;
};
