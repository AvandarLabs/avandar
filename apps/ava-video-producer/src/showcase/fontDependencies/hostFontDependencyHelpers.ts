/**
 * Thin standalone font-dependency helpers for render roots, browser previews,
 * and staging/fingerprint scripts that start from a stock request, storyboard,
 * helper, or fixed composition rather than a full `Film`.
 */
import { makeFontDependenciesFromCollected } from "../../videoTheme/VideoThemeHashes/typographyDependencyHelpers";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { collectDerivedAppBodyFontDependencies } from "./collectDerivedAppBodyFontDependencies";
import {
  collectStageRoleFontDependencies,
  collectStockRequestFontDependencies,
} from "./filmFontDependencyHelpers";
import { collectPlanFontDependencies } from "./shotFontDependencyHelpers";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { FontDependencies } from "../../videoTheme/typographyDependencies.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StageRoleName } from "./shotStageRoleHelpers/shotStageRoleHelpers";

const FIXED_COMPOSITION_ROLES: Record<
  "title-study" | "motion-lab" | "demo",
  readonly StageRoleName[]
> = {
  "title-study": ["title", "kicker"],
  "motion-lab": ["title", "kicker", "appTitle", "appBody"],
  demo: ["title", "kicker", "appTitle", "appBody"],
};

/** Derives font dependencies for one stock request inside an ambient source. */
export function getFontDependenciesFromStockSource(
  options: Readonly<{
    source: VideoThemeSource;
    request: Readonly<StockRequest>;
  }>,
): FontDependencies {
  return makeFontDependenciesFromCollected(
    collectStockRequestFontDependencies({
      outerSource: options.source,
      request: options.request,
      scopePath: `stock:${options.request.preset}`,
    }),
  );
}

/** Derives font dependencies for a standalone stock composition request. */
export function getFontDependenciesFromStockRequest(
  options: Readonly<{
    request: Readonly<StockRequest>;
    theme?: VideoThemeSnapshot;
  }>,
): FontDependencies {
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: options.theme,
    overrideIds: [],
  });
  return getFontDependenciesFromStockSource({
    source: outerSource,
    request: options.request,
  });
}

type StoryboardFontDependenciesOptions = {
  plan: Storyboard;
  theme?: VideoThemeSnapshot;
  showCaptions?: boolean;
  overrideIds?: string[];
};

/** Derives font dependencies for a storyboard plan and optional theme. */
export function getFontDependenciesFromStoryboard(
  options: Readonly<StoryboardFontDependenciesOptions>,
): FontDependencies {
  const {
    plan,
    theme,
    showCaptions = plan.captions,
    overrideIds = [plan.id],
  } = options;
  const filmSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds,
  });
  const syntheticFilm = {
    id: overrideIds[0] ?? plan.id,
    kind: "storyboard" as const,
    source: "",
    frames: 1,
    fps: plan.fps,
    width: plan.width,
    height: plan.height,
    delivery: plan.delivery,
    loop: plan.purpose !== "standalone",
    showCaptions,
    plan: plan as Storyboard,
    theme,
  };
  return makeFontDependenciesFromCollected(
    collectPlanFontDependencies({
      film: syntheticFilm,
      plan,
      filmSource,
      collectStageRoles: collectStageRoleFontDependencies,
      collectStockRequest: collectStockRequestFontDependencies,
    }),
  );
}

/** Derives font dependencies for a fixed Studio composition root. */
export function getFontDependenciesFromFixedComposition(
  options: Readonly<{
    kind: "title-study" | "motion-lab" | "demo";
    source: VideoThemeSource;
  }>,
): FontDependencies {
  const { kind, source } = options;
  const stage = collectStageRoleFontDependencies({
    source,
    scopePath: `composition:${kind}`,
    roleNames: FIXED_COMPOSITION_ROLES[kind],
  });
  const derived = collectDerivedAppBodyFontDependencies({
    source,
    film: { kind },
  });
  return makeFontDependenciesFromCollected({
    bindings: [...stage.bindings, ...derived.bindings],
    assets: [...stage.assets, ...derived.assets],
  });
}

/** Derives font dependencies for a helper preview inside an ambient source. */
export function getFontDependenciesFromHelperSource(
  options: Readonly<{
    source: VideoThemeSource;
    helperId: string;
  }>,
): FontDependencies {
  const scopedSource = getScopedVideoThemeSource({
    outer: options.source,
    inner: { overrideIds: [options.helperId] },
  });
  const stage = collectStageRoleFontDependencies({
    source: scopedSource,
    scopePath: `helper:${options.helperId}`,
    roleNames: ["appBody", "command"],
  });
  const derived = collectDerivedAppBodyFontDependencies({
    source: scopedSource,
    film: { kind: "helper", helper: options.helperId },
  });
  return makeFontDependenciesFromCollected({
    bindings: [...stage.bindings, ...derived.bindings],
    assets: [...stage.assets, ...derived.assets],
  });
}

/** True when any storyboard shot or continuity beat renders product UI. */
export function hasProductShotsInStoryboard(
  plan: Readonly<Storyboard>,
): boolean {
  return plan.shots.some((shot) => {
    return (
      shot.scene === "avandar" ||
      (shot.scene === "continuity" &&
        shot.props.beats.some((beat) => {
          return beat.content.kind === "product";
        }))
    );
  });
}
