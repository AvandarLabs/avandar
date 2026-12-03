import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoCssValues } from "../../videoTheme/VideoCssValues/VideoCssValues";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type { CSSProperties } from "react";

const STAGE_TEXT_FIELDS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "color",
] as const;

/** One CSS property a stage text role sets. */
export type StageTextField = (typeof STAGE_TEXT_FIELDS)[number];

type StageTextStyleOptions = {
  role: Readonly<ResolvedTypeStyle>;
  fields?: readonly StageTextField[];
  sizePx?: number;
};

let classicMotion: VideoMotion | undefined;

function _getClassicStageTheme(): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE);
}

function _getClassicStageMotion(): VideoMotion {
  classicMotion ??= makeVideoMotionFromTokens(
    _getClassicStageTheme().semantic.motion,
  );
  return classicMotion;
}

type FieldStyleOptions = {
  role: Readonly<ResolvedTypeStyle>;
  fields: readonly StageTextField[];
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
};

type CuratedStyleOptions = {
  role: Readonly<ResolvedTypeStyle>;
  fields: readonly StageTextField[];
  style: Readonly<
    Extract<ReturnType<typeof getTextStyleFromTypeStyle>, { ok: true }>["value"]
  >;
};

function _buildFieldStyle({
  role,
  fields,
  fontFamily,
  fontSize,
  fontWeight,
}: Readonly<FieldStyleOptions>): CSSProperties {
  const style: CSSProperties = {
    fontFamily,
    fontSize,
    fontWeight,
    lineHeight: role.lineHeight,
    letterSpacing:
      role.letterSpacing === undefined ? undefined : `${role.letterSpacing}em`,
    color: VideoCssValues.makeColorFromAlpha({
      color: role.color,
      alpha: role.alpha,
    }),
  };
  return Object.fromEntries(
    fields.flatMap((field) => {
      return style[field] === undefined ? [] : [[field, style[field]]];
    }),
  );
}

function _buildCuratedStyle({
  role,
  fields,
  style,
}: Readonly<CuratedStyleOptions>): CSSProperties {
  const presentation = getTextPresentationFromRun({ style });
  if (presentation.profile !== "generic") {
    return {};
  }
  const { attributes } = presentation;
  return {
    fontFamily: attributes.fontFamily,
    fontStyle: attributes.fontStyle,
    fontKerning: attributes.fontKerning,
    fontVariantLigatures: attributes.fontVariantLigatures,
    fontSynthesis: attributes.fontSynthesis,
    fontOpticalSizing: attributes.fontOpticalSizing,
    fontFeatureSettings: attributes.fontFeatureSettings,
    fontVariantNumeric: attributes.fontVariantNumeric,
    ..._buildFieldStyle({
      role,
      fields,
      fontFamily: attributes.fontFamily,
      fontSize: attributes.fontSize,
      fontWeight: attributes.fontWeight,
    }),
  };
}

function _getStageTextStyle({
  role,
  fields = STAGE_TEXT_FIELDS,
  sizePx,
}: Readonly<StageTextStyleOptions>): CSSProperties {
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx: sizePx ?? role.fontSize,
    defaultLineHeight: 1.22,
  });
  if (!resolved.ok) {
    const issue = resolved.issues[0];
    throw new Error(
      `Unsupported stage text role (${issue?.reason ?? "invalid-input"}: ${issue?.fontId ?? role.fontId})`,
    );
  }
  if (resolved.value.profile === "classic") {
    return _buildFieldStyle({
      role,
      fields,
      fontFamily: role.fontFamily,
      fontSize: role.fontSize,
      fontWeight: role.fontWeight,
    });
  }
  return _buildCuratedStyle({ role, fields, style: resolved.value });
}

/** Provides classic motion defaults and converts stage text roles to CSS. */
export const StageTheme = {
  /** Every CSS property a stage text role can supply. */
  textFields: STAGE_TEXT_FIELDS,
  /** Whether a value names a CSS property a stage text role can supply. */
  isTextField: (value: unknown): value is StageTextField => {
    return STAGE_TEXT_FIELDS.some((field) => {
      return field === value;
    });
  },
  /**
   * The `classic` theme, resolved once. Pure stage helpers that take the
   * theme's motion as an argument default to it, for a caller that renders
   * outside any video theme, such as a unit test.
   */
  getClassicStageTheme: _getClassicStageTheme,
  /** `VideoMotion` for `classic`, the default of every pure stage helper. */
  getClassicStageMotion: _getClassicStageMotion,
  /**
   * The CSS of a stage text role: its face, size, weight, and colour, plus
   * its line height and tracking when the role sets them. Curated roles also
   * emit the shared presentation adapter's CSS alias and feature settings,
   * while Classic roles emit only the requested legacy fields.
   */
  getStageTextStyle: _getStageTextStyle,
};
