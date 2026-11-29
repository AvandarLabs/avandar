import { match } from "ts-pattern";
import { ContinuityThemePlans } from "../../continuity/ContinuityThemePlans/ContinuityThemePlans";
import { makeThemePatchesFromTheme } from "../../storyboard/StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import {
  getHeaderStageRolesFromProps,
  getStaticStageRolesFromShot,
  type StageRoleName,
} from "./shotStageRoleHelpers/shotStageRoleHelpers";
import type { ContinuityBeat } from "../../continuity/continuitySchema/continuitySchema";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { Shot, Storyboard } from "../../storyboard/schema/schema";
import type {
  FontAssetDependency,
  FontRoleBinding,
} from "../../videoTheme/typographyDependencies.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { FontRegistryInputs } from "../../videoTheme/VideoThemeHashes/typographyDependencyHelpers";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/** Raw bindings and assets accumulated before final sorting and hashing. */
export type CollectedFontDependencies = {
  bindings: FontRoleBinding[];
  assets: FontAssetDependency[];
};

type StageCollector = (
  options: Readonly<
    FontRegistryInputs & {
      source: VideoThemeSource;
      scopePath: string;
      roleNames: readonly StageRoleName[];
    }
  >,
) => CollectedFontDependencies;

type StockCollector = (
  options: Readonly<
    FontRegistryInputs & {
      outerSource: VideoThemeSource;
      request: Readonly<StockRequest>;
      scopePath: string;
    }
  >,
) => CollectedFontDependencies;

type ShotCollectors = {
  collectStageRoles: StageCollector;
  collectStockRequest: StockCollector;
};

const EMPTY_COLLECTED: CollectedFontDependencies = { bindings: [], assets: [] };

function _mergeCollected(
  parts: readonly CollectedFontDependencies[],
): CollectedFontDependencies {
  return {
    bindings: parts.flatMap((part) => {
      return part.bindings;
    }),
    assets: parts.flatMap((part) => {
      return part.assets;
    }),
  };
}

function _getContinuityBeatStageRoles(
  beat: Readonly<ContinuityBeat>,
): StageRoleName[] {
  const showHeader =
    beat.content.kind !== "product" && beat.content.kind !== "composite";
  return [
    ...(showHeader ? (["heading", "subtitle"] as const) : []),
    ...(beat.token ? (["sharedObject"] as const) : []),
    ...(beat.content.kind === "thesis"
      ? (["thesis", "thesisEmphasis"] as const)
      : []),
    ...(beat.content.kind === "composite" ? (["floatingLabel"] as const) : []),
  ];
}

function _collectContinuityContent(
  options: Readonly<
    FontRegistryInputs &
      Pick<ShotCollectors, "collectStockRequest"> & {
        content: ContinuityBeat["content"];
        beatScope: string;
        shotSource: VideoThemeSource;
      }
  >,
): CollectedFontDependencies {
  const { content, beatScope, shotSource, registry, curatedInstances } =
    options;
  return match(content)
    .with({ kind: "stock" }, (matched) => {
      return options.collectStockRequest({
        outerSource: shotSource,
        request: matched.request,
        scopePath: `${beatScope}:stock:${matched.request.preset}`,
        registry,
        curatedInstances,
      });
    })
    .with({ kind: "composite" }, (matched) => {
      return _mergeCollected(
        matched.diagrams.map((diagram, diagramIndex) => {
          return options.collectStockRequest({
            outerSource: shotSource,
            request: diagram.request,
            scopePath: `${beatScope}:diagram:${diagramIndex}:stock:${diagram.request.preset}`,
            registry,
            curatedInstances,
          });
        }),
      );
    })
    .with({ kind: "thesis" }, { kind: "product" }, () => {
      return EMPTY_COLLECTED;
    })
    .exhaustive();
}

type ContinuityBeatOptions = FontRegistryInputs &
  ShotCollectors & {
    beat: Readonly<ContinuityBeat>;
    beatIndex: number;
    shotSource: VideoThemeSource;
    scopePath: string;
  };

function _collectContinuityBeat(
  options: Readonly<ContinuityBeatOptions>,
): CollectedFontDependencies {
  const { beat, beatIndex, shotSource, scopePath, registry, curatedInstances } =
    options;
  const beatScope = `${scopePath}:beat:${beatIndex}:${beat.id}`;
  const stagePart = options.collectStageRoles({
    source: shotSource,
    scopePath: beatScope,
    roleNames: _getContinuityBeatStageRoles(beat),
    registry,
    curatedInstances,
  });
  const contentPart = _collectContinuityContent({
    content: beat.content,
    beatScope,
    shotSource,
    collectStockRequest: options.collectStockRequest,
    registry,
    curatedInstances,
  });
  return _mergeCollected([stagePart, contentPart]);
}

function _collectContinuityShot(
  options: Readonly<
    FontRegistryInputs &
      ShotCollectors & {
        shot: Extract<Shot, { scene: "continuity" }>;
        shotSource: VideoThemeSource;
        scopePath: string;
      }
  >,
): CollectedFontDependencies {
  const { shot, shotSource, scopePath, registry, curatedInstances } = options;
  const status = options.collectStageRoles({
    source: shotSource,
    scopePath: `${scopePath}:status`,
    roleNames: ["evidence"],
    registry,
    curatedInstances,
  });
  const beats = shot.props.beats.map((beat, beatIndex) => {
    return _collectContinuityBeat({
      beat,
      beatIndex,
      shotSource,
      scopePath,
      collectStageRoles: options.collectStageRoles,
      collectStockRequest: options.collectStockRequest,
      registry,
      curatedInstances,
    });
  });
  return _mergeCollected([status, ...beats]);
}

function _collectShotDependencies(
  options: Readonly<
    FontRegistryInputs &
      ShotCollectors & {
        shot: Shot;
        shotIndex: number;
        planSource: VideoThemeSource;
      }
  >,
): CollectedFontDependencies {
  const { shot, shotIndex, planSource, registry, curatedInstances } = options;
  const shotSource = getScopedVideoThemeSource({
    outer: planSource,
    inner: { patches: makeThemePatchesFromTheme(shot.theme) },
  });
  const scopePath = `shot:${shotIndex}:${shot.id}`;
  if (shot.scene === "continuity") {
    return _collectContinuityShot({ ...options, shot, shotSource, scopePath });
  }
  if (shot.scene === "stock") {
    return _mergeCollected([
      options.collectStageRoles({
        source: shotSource,
        scopePath,
        roleNames: getHeaderStageRolesFromProps(shot.props),
        registry,
        curatedInstances,
      }),
      options.collectStockRequest({
        outerSource: shotSource,
        request: shot.props,
        scopePath: `${scopePath}:stock:${shot.props.preset}`,
        registry,
        curatedInstances,
      }),
    ]);
  }
  return options.collectStageRoles({
    source: shotSource,
    scopePath,
    roleNames: getStaticStageRolesFromShot(shot),
    registry,
    curatedInstances,
  });
}

type CollectPlanFontDependenciesOptions = FontRegistryInputs &
  ShotCollectors & {
    planContext: Readonly<{
      id: string;
      theme?: VideoThemeSnapshot;
      showCaptions: boolean;
    }>;
    plan: Readonly<Storyboard>;
    filmSource: VideoThemeSource;
  };

function _collectCaptionDependencies(
  options: Readonly<
    FontRegistryInputs &
      Pick<ShotCollectors, "collectStageRoles"> & {
        themedPlan: Readonly<Storyboard>;
        showCaptions: boolean;
        planSource: VideoThemeSource;
      }
  >,
): CollectedFontDependencies {
  const { themedPlan, showCaptions, planSource, registry, curatedInstances } =
    options;
  const hasVisibleCaptions =
    themedPlan.captions && showCaptions && themedPlan.narration.length > 0;
  if (!hasVisibleCaptions) {
    return EMPTY_COLLECTED;
  }
  return options.collectStageRoles({
    source: planSource,
    scopePath: "captions",
    roleNames: ["caption"],
    registry,
    curatedInstances,
  });
}

/**
 * Collects scoped stage and nested stock font dependencies across a themed
 * storyboard plan, including optional captions, every shot scene, and nested
 * continuity/stock scopes.
 */
export function collectPlanFontDependencies(
  options: Readonly<CollectPlanFontDependenciesOptions>,
): CollectedFontDependencies {
  const { planContext, plan, filmSource, registry, curatedInstances } = options;
  const themedPlan = ContinuityThemePlans.fromVideoThemeSnapshot({
    plan,
    snapshot: planContext.theme,
    overrideIds: filmSource.scope?.overrideIds ?? [planContext.id],
  });
  const planSource = getScopedVideoThemeSource({
    outer: filmSource,
    inner: { patches: makeThemePatchesFromTheme(themedPlan.theme) },
  });
  const captions = _collectCaptionDependencies({
    themedPlan,
    showCaptions: planContext.showCaptions,
    planSource,
    collectStageRoles: options.collectStageRoles,
    registry,
    curatedInstances,
  });
  const shots = themedPlan.shots.map((shot, shotIndex) => {
    return _collectShotDependencies({
      shot,
      shotIndex,
      planSource,
      collectStageRoles: options.collectStageRoles,
      collectStockRequest: options.collectStockRequest,
      registry,
      curatedInstances,
    });
  });
  return _mergeCollected([captions, ...shots]);
}
