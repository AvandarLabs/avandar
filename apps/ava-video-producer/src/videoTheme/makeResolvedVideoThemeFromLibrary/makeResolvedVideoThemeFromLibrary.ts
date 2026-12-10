import { makeObjectFromEntries, omit } from "@avandar/utils";
import {
  DEFAULT_THEME,
  mergeMantineTheme,
  type MantineTheme,
} from "@mantine/core";
import { TEXT_METRICS_ALGORITHM_VERSION } from "../../textMetrics/textMetrics.constants";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getResolvedTokenValue } from "../getResolvedTokenValue";
import { isCameraSafeEasing } from "../isCameraSafeEasing/isCameraSafeEasing";
import { mergeVideoThemeLayers } from "../mergeVideoThemeLayers/mergeVideoThemeLayers";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import { VideoCssValues } from "../VideoCssValues/VideoCssValues";
import { CuratedFontInstances } from "../videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../videoFontRegistry/VideoFonts";
import { VideoThemeError } from "../VideoThemeError";
import { getRoleDependenciesFromResolvedTiers } from "../VideoThemeHashes/getRoleDependenciesFromResolvedTiers";
import { VideoThemeHashes } from "../VideoThemeHashes/VideoThemeHashes";
import { makeResolvedTokenTiersFromMergedTheme } from "./makeResolvedTokenTiersFromMergedTheme/makeResolvedTokenTiersFromMergedTheme";
import type {
  ResolvedTypeStyle,
  TokenDefinition,
  ResolvedVideoAtomic,
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
  ResolvedVideoTheme,
  VideoThemeIssue,
  VideoThemeLibrary,
  VideoThemePatch,
  VideoThemeScope,
} from "../videoTheme.types";

const MANTINE_SHADOW_KEYS = ["xs", "sm", "md", "lg", "xl"] as const;
function _createMantineTheme(merged: VideoThemePatch) {
  const mantineKeys = omit(merged, ["other", "components"]);
  try {
    return mergeMantineTheme(DEFAULT_THEME, mantineKeys);
  } catch (error) {
    throw new VideoThemeError([
      {
        path: "primaryColor",
        message: error instanceof Error ? error.message : String(error),
      },
    ]);
  }
}
function _findTypefaceIssues(
  tiers: Readonly<{
    atomic: ResolvedVideoAtomic;
    semantic: ResolvedVideoSemantic;
    components: ResolvedVideoComponents;
  }>,
): VideoThemeIssue[] {
  return TokenCatalog.listTokenDefinitions()
    .filter(({ definition }) => {
      return (
        definition.kind === "typeStyle" && definition.surface !== undefined
      );
    })
    .flatMap(({ path, definition }) => {
      const style = getResolvedTokenValue({
        theme: tiers,
        path,
      }) as ResolvedTypeStyle | undefined;
      return style ? _getRoleIssues({ path, definition, style }) : [];
    });
}
/** The weights of a curated font's instances, in registry order. */
function _listCuratedWeights(fontId: VideoFontId): number[] {
  return CuratedFontInstances.all
    .filter((instance) => {
      return instance.fontId === fontId;
    })
    .map((instance) => {
      return instance.font.weight;
    });
}
function _getRoleIssues({
  path,
  definition,
  style,
}: Readonly<{
  path: string;
  definition: Readonly<TokenDefinition>;
  style: Readonly<ResolvedTypeStyle>;
}>): VideoThemeIssue[] {
  const font = VIDEO_FONT_REGISTRY[style.fontId];
  if (
    definition.surface === "graphic" &&
    font.source !== "curated" &&
    !font.measured
  ) {
    return [
      {
        path,
        message: `Graphic text needs a font with measured glyph widths, such as Arial or Courier New. ${font.label} has none.`,
        reason: "unmeasured-graphic-font",
      },
    ];
  }
  const result = getTextStyleFromTypeStyle({
    role: style,
    sizePx: style.fontSize,
    defaultLineHeight: 1.22,
  });
  if (result.ok) {
    return [];
  }
  const weights = _listCuratedWeights(style.fontId);
  return result.issues.map((issue) => {
    return {
      path,
      message: `${font.label}: ${issue.reason} (${issue.field ?? "font"}). Select a normal instance at weight ${weights.join(", ")} and normal or admitted tabular figures.`,
      reason: "unsupported-curated-style",
    };
  });
}
function _findUnsafeCameraCurves(
  semantic: ResolvedVideoSemantic,
): VideoThemeIssue[] {
  const curves = [
    ...Object.entries(semantic.camera.easing).map(([name, easing]) => {
      return [`camera.easing.${name}`, easing] as const;
    }),
    ...Object.entries(semantic.camera.presets).map(([name, preset]) => {
      return [`camera.presets.${name}.easing`, preset.easing] as const;
    }),
  ];
  return curves
    .filter(([, easing]) => {
      return !isCameraSafeEasing(easing);
    })
    .map(([path]) => {
      return {
        path,
        message:
          "A camera curve must keep its control points between 0 and 1, or be the cubic in-out, so the camera stays between its framings.",
      };
    });
}
function _deriveMantineShadows({
  atomic,
  color,
}: Readonly<{
  atomic: ResolvedVideoAtomic;
  color: string;
}>) {
  return Object.fromEntries(
    MANTINE_SHADOW_KEYS.flatMap((key) => {
      const shadow = atomic.shadow[key];
      return shadow
        ? [
            [
              key,
              VideoCssValues.makeBoxShadowFromElevation({
                layers: shadow.layers,
                color,
              }),
            ],
          ]
        : [];
    }),
  );
}
type ResolvedContent = Readonly<{
  atomic: ResolvedVideoAtomic;
  semantic: ResolvedVideoSemantic;
  components: ResolvedVideoComponents;
  isDarkGround: boolean;
}>;
function _findRuleIssues(content: ResolvedContent): VideoThemeIssue[] {
  return [
    ..._findTypefaceIssues(content),
    ..._findUnsafeCameraCurves(content.semantic),
  ];
}
function _buildMantineFromContent({
  mantine,
  content,
}: Readonly<{
  mantine: MantineTheme;
  content: ResolvedContent;
}>): MantineTheme {
  return mergeMantineTheme(mantine, {
    shadows: _deriveMantineShadows({
      atomic: content.atomic,
      color: content.semantic.color.shadowColor,
    }),
    components: makeObjectFromEntries(
      Object.entries(content.components).map(([name, defaultProps]) => {
        return [name, { defaultProps }];
      }),
    ),
    other: { video: { atomic: content.atomic, semantic: content.semantic } },
  });
}
function _getResolvedContent(
  tiers: ReturnType<typeof makeResolvedTokenTiersFromMergedTheme>,
): ResolvedContent {
  const content: ResolvedContent = {
    atomic: tiers.atomic as ResolvedVideoAtomic,
    semantic: tiers.semantic as ResolvedVideoSemantic,
    components: tiers.components as ResolvedVideoComponents,
    isDarkGround: tiers.isDarkGround,
  };
  const ruleIssues = _findRuleIssues(content);
  if (ruleIssues.length > 0) {
    throw new VideoThemeError(ruleIssues);
  }
  return content;
}
/**
 * Resolves a theme for one item: merges its layers (see
 * `mergeVideoThemeLayers`), resolves every token, enforces measured fonts
 * for graphic text, and returns concrete values plus a Mantine theme whose
 * `components` carry each themed shape's `defaultProps` and whose
 * `other.video` carries the resolved tiers. Throws a `VideoThemeError`
 * listing every problem. It is pure and DOM-free, so the gallery, the live
 * player, renders, and the save route all resolve the same way.
 */
export function makeResolvedVideoThemeFromLibrary({
  library,
  themeId,
  scope = {},
}: Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  scope?: VideoThemeScope;
}>): ResolvedVideoTheme {
  const document = library.get(themeId);
  if (!document) {
    throw new VideoThemeError([
      { path: "id", message: `Unknown theme "${themeId}"` },
    ]);
  }
  const merged = mergeVideoThemeLayers({
    library,
    themeId,
    scope,
  });
  const mantine = _createMantineTheme(merged);
  const tiers = makeResolvedTokenTiersFromMergedTheme({ merged, mantine });
  if (tiers.issues.length > 0) {
    throw new VideoThemeError(tiers.issues);
  }
  const content = _getResolvedContent(tiers);
  const typographySignature = VideoThemeHashes.fromTypographyDependencies({
    algorithmVersion: TEXT_METRICS_ALGORITHM_VERSION,
    roles: getRoleDependenciesFromResolvedTiers({ tiers: content }),
  });
  return {
    id: themeId,
    label: document.label,
    hash: VideoThemeHashes.fromContent({
      ...content,
      typographySignature,
    }),
    typographySignature,
    ...content,
    mantine: _buildMantineFromContent({
      mantine,
      content,
    }),
  };
}
