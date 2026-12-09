/**
 * Shared helpers that map resolved type styles and theme tiers into canonical
 * typography bindings for hashing into `ResolvedVideoTheme`.
 */
import { TEXT_METRICS_ALGORITHM_VERSION } from "../../textMetrics/textMetrics.constants";
import { getResolvedTokenValue } from "../getResolvedTokenValue";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import {
  CuratedFontInstances,
  type CuratedFontInstance,
} from "../videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_REGISTRY,
  type VideoFont,
  type VideoFontId,
} from "../videoFontRegistry/VideoFonts";
import { VideoThemeError } from "../VideoThemeError";
import {
  CLASSIC_TYPOGRAPHY_ALGORITHM_VERSION,
  compareCanonicalText,
  getFallbackAssetsFromCuratedInstance,
  makeAssetFromBundledFont,
} from "./typographyAssetHelpers";
import type {
  FontRoleBinding,
  TextRenderingFeatures,
} from "../typographyDependencies.types";
import type {
  ResolvedTypeStyle,
  ResolvedVideoAtomic,
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
} from "../videoTheme.types";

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
  curatedInstances?: readonly CuratedFontInstance[];
};

type RoleDependencyOptions = FontRegistryInputs & {
  role: Readonly<ResolvedTypeStyle>;
  rolePath: string;
  scopePath: string;
  overrideIds: readonly string[];
  slotId?: string;
};

function _getClassicRoleBinding(
  options: Readonly<
    Omit<RoleDependencyOptions, "registry" | "curatedInstances"> & {
      font: Exclude<VideoFont, { source: "curated" }>;
    }
  >,
): FontRoleBinding {
  const { role, font, rolePath, scopePath, overrideIds, slotId } = options;
  const style = role.fontStyle ?? "normal";
  const figures =
    role.fontVariantNumeric === "tabular-nums" ? "tabular" : "normal";
  const asset =
    font.source === "bundled"
      ? makeAssetFromBundledFont({ fontId: role.fontId, font })
      : undefined;
  return {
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
  };
}

function _findCuratedInstance(
  options: Readonly<{
    role: Readonly<ResolvedTypeStyle>;
    rolePath: string;
    curatedInstances: readonly CuratedFontInstance[];
  }>,
): CuratedFontInstance {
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

function _getCuratedRoleBinding(
  options: Readonly<
    RoleDependencyOptions & { curatedInstances: readonly CuratedFontInstance[] }
  >,
): FontRoleBinding {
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
  };
}

/**
 * Derives one scoped role binding from a resolved type style, reading actual
 * font, weight, style, and figure fields.
 */
function _getRoleBindingFromTypeStyle(
  options: Readonly<RoleDependencyOptions>,
): FontRoleBinding {
  const registry = options.registry ?? VIDEO_FONT_REGISTRY;
  const curatedInstances = options.curatedInstances ?? CuratedFontInstances.all;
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
    ? _getCuratedRoleBinding({ ...options, curatedInstances })
    : _getClassicRoleBinding({ ...options, font });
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
            _getRoleBindingFromTypeStyle({
              role,
              rolePath: path,
              scopePath: "theme",
              overrideIds: [],
              registry: options.registry,
              curatedInstances: options.curatedInstances,
            }),
          ]
        : [];
    });
}
