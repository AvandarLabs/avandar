/**
 * Shared helpers that map resolved type styles and theme tiers into canonical
 * typography bindings, sorted font asset closures, and synchronous signatures.
 */
import { TEXT_METRICS_ALGORITHM_VERSION } from "../../textMetrics/textMetrics.constants";
import { getResolvedTokenValue } from "../getResolvedTokenValue";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import { CURATED_FONT_INSTANCES } from "../videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_REGISTRY,
  type VideoFont,
  type VideoFontId,
} from "../videoFontRegistry/VideoFonts";
import { VideoThemeError } from "../VideoThemeError";
import {
  BUNDLED_FONT_ASSET_SHA256,
  CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION,
  compareCanonicalText,
  compareFontAssets,
  compareFontBindings,
  compareFontDigests,
  getFallbackAssetsFromCuratedInstance,
  makeAssetFromBundledFont,
  makeAssetFromCuratedInstance,
  makeDigestFromFontAsset,
} from "./typographyAssetHelpers";
import { VideoThemeHashes } from "./VideoThemeHashes";
import type {
  FontAssetDependency,
  FontDependencies,
  FontRoleBinding,
  TextRenderingFeatures,
} from "../typographyDependencies.types";
import type {
  ResolvedTypeStyle,
  ResolvedVideoAtomic,
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
} from "../videoTheme.types";

export { BUNDLED_FONT_ASSET_SHA256, CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION };

const GENERIC_DISABLED_FEATURES: TextRenderingFeatures = {
  kerning: false,
  ligatures: false,
  contextualAlternates: false,
  opticalSizing: false,
  synthesis: false,
};

/** Registry inputs injectable by tests to prove order independence. */
export type FontRegistryInputs = {
  registry?: Readonly<Record<VideoFontId, VideoFont>>;
  curatedInstances?: typeof CURATED_FONT_INSTANCES;
};

type RoleDependencyOptions = FontRegistryInputs & {
  role: Readonly<ResolvedTypeStyle>;
  rolePath: string;
  scopePath: string;
  overrideIds: readonly string[];
  slotId?: string;
};

type RoleDependencyResult = {
  binding: FontRoleBinding;
  assets: FontAssetDependency[];
};

function _getClassicRoleDependencies(
  options: Readonly<
    Omit<RoleDependencyOptions, "registry" | "curatedInstances"> & {
      font: Exclude<VideoFont, { source: "curated" }>;
    }
  >,
): RoleDependencyResult {
  const { role, font, rolePath, scopePath, overrideIds, slotId } = options;
  const style = role.fontStyle ?? "normal";
  const figures =
    role.fontVariantNumeric === "tabular-nums" ? "tabular" : "normal";
  const asset =
    font.source === "bundled"
      ? makeAssetFromBundledFont({ fontId: role.fontId, font })
      : undefined;
  return {
    binding: {
      scopePath,
      overrideIds: [...overrideIds],
      rolePath,
      ...(slotId === undefined ? {} : { slotId }),
      profile: "classic",
      fontId: role.fontId,
      instanceId: asset ? asset.instanceId : `${role.fontWeight}-${style}`,
      weight: role.fontWeight,
      style,
      figures,
      ...(asset ? { assetSha256: asset.assetSha256 } : {}),
      algorithmVersion: CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION,
    },
    assets: asset ? [asset] : [],
  };
}

function _findCuratedInstance(
  options: Readonly<{
    role: Readonly<ResolvedTypeStyle>;
    rolePath: string;
    curatedInstances: typeof CURATED_FONT_INSTANCES;
  }>,
): (typeof CURATED_FONT_INSTANCES)[number] {
  const style = options.role.fontStyle ?? "normal";
  const instance = options.curatedInstances.find((candidate) => {
    return (
      candidate.fontId === options.role.fontId &&
      candidate.font.weight === options.role.fontWeight &&
      candidate.font.style === style
    );
  });
  if (!instance) {
    throw new VideoThemeError([
      {
        path: options.rolePath,
        message: `Unsupported curated font instance ${options.role.fontId}/${options.role.fontWeight}/${style}`,
      },
    ]);
  }
  return instance;
}

function _getCuratedRoleDependencies(
  options: Readonly<
    RoleDependencyOptions & { curatedInstances: typeof CURATED_FONT_INSTANCES }
  >,
): RoleDependencyResult {
  const { role, rolePath, scopePath, overrideIds, slotId, curatedInstances } =
    options;
  const instance = _findCuratedInstance({ role, rolePath, curatedInstances });
  const fallbacks = getFallbackAssetsFromCuratedInstance({
    fontId: instance.fontId,
    instanceId: instance.instanceId,
    curatedInstances,
  });
  const figures =
    role.fontVariantNumeric === "tabular-nums" ? "tabular" : "normal";
  return {
    binding: {
      scopePath,
      overrideIds: [...overrideIds],
      rolePath,
      ...(slotId === undefined ? {} : { slotId }),
      profile: "generic",
      fontId: instance.fontId,
      instanceId: instance.instanceId,
      weight: instance.font.weight,
      style: instance.font.style,
      figures,
      features: { ...GENERIC_DISABLED_FEATURES },
      assetSha256: instance.assetSha256,
      metricsSha256: instance.metricsSha256,
      algorithmVersion: TEXT_METRICS_ALGORITHM_VERSION,
      fontAlgorithmVersion: instance.font.algorithmVersion,
      ...(fallbacks.digests.length > 0 ? { fallbacks: fallbacks.digests } : {}),
    },
    assets: [makeAssetFromCuratedInstance(instance), ...fallbacks.assets],
  };
}

/**
 * Derives one scoped role binding and its required local font assets from a
 * resolved type style, reading actual font, weight, style, and figure fields.
 */
export function getFontDependenciesFromTypeStyle(
  options: Readonly<RoleDependencyOptions>,
): RoleDependencyResult {
  const registry = options.registry ?? VIDEO_FONT_REGISTRY;
  const curatedInstances = options.curatedInstances ?? CURATED_FONT_INSTANCES;
  const font = registry[options.role.fontId];
  if (!font) {
    throw new VideoThemeError([
      {
        path: options.rolePath,
        message: `Unknown font id "${options.role.fontId}"`,
      },
    ]);
  }
  return font.source === "curated"
    ? _getCuratedRoleDependencies({ ...options, curatedInstances })
    : _getClassicRoleDependencies({ ...options, font });
}

/**
 * Extracts canonically sorted typography bindings for every resolved typeStyle
 * role in a theme's token tiers, for hashing into `ResolvedVideoTheme`.
 */
export function getRoleDependenciesFromResolvedTiers(
  options: Readonly<
    FontRegistryInputs & {
      tiers: Readonly<{
        atomic: ResolvedVideoAtomic;
        semantic: ResolvedVideoSemantic;
        components: ResolvedVideoComponents;
      }>;
    }
  >,
): FontRoleBinding[] {
  return TokenCatalog.listTokenDefinitions()
    .filter(({ definition }) => {
      return definition.kind === "typeStyle";
    })
    .sort((left, right) => {
      return compareCanonicalText(left.path, right.path);
    })
    .flatMap(({ path }) => {
      const role = getResolvedTokenValue({ theme: options.tiers, path }) as
        | ResolvedTypeStyle
        | undefined;
      return role
        ? [
            getFontDependenciesFromTypeStyle({
              role,
              rolePath: path,
              scopePath: "theme",
              overrideIds: [],
              registry: options.registry,
              curatedInstances: options.curatedInstances,
            }).binding,
          ]
        : [];
    });
}

/**
 * Deduplicates and canonically sorts collected bindings and assets, then hashes
 * the full manifest into a deterministic `filmFontSignature`.
 */
export function makeFontDependenciesFromCollected(
  options: Readonly<{
    bindings: readonly FontRoleBinding[];
    assets: readonly FontAssetDependency[];
  }>,
): FontDependencies {
  const bindings = [...options.bindings].sort(compareFontBindings);
  const assetByKey = new Map<string, FontAssetDependency>();
  options.assets.forEach((asset) => {
    const key = `${asset.fontId}\0${asset.instanceId}\0${asset.assetSha256}\0${asset.metricsSha256 ?? ""}`;
    assetByKey.set(key, asset);
  });
  const assets = [...assetByKey.values()].sort(compareFontAssets);
  const instanceDigests = assets
    .map(makeDigestFromFontAsset)
    .sort(compareFontDigests);
  return {
    filmFontSignature: VideoThemeHashes.fromTypographyDependencies({
      algorithmVersion: TEXT_METRICS_ALGORITHM_VERSION,
      bindings,
      assets,
      instanceDigests,
    }),
    assets,
    bindings,
    instanceDigests,
  };
}
