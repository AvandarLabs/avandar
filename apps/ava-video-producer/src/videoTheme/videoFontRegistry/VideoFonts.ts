import { objectKeys } from "@avandar/utils";
import registry from "./videoFontRegistry.json";

/** A registered font id, such as `figtree` or `courier`. */
export type VideoFontId = keyof typeof registry;

/** Whether a face gives every character the same width. */
type FontSpacing = "proportional" | "monospace";

/** A face shipped as a woff2 in `public/fonts` and loaded before rendering. */
export type BundledVideoFont = Readonly<{
  label: string;
  source: "bundled";
  file: string;
  face: string;
  weight: string;
  stack: string;
  spacing: FontSpacing;
  measured: boolean;
}>;

/** A face expected on the rendering machine, such as Arial. */
export type SystemVideoFont = Readonly<{
  label: string;
  source: "system";
  stack: string;
  spacing: FontSpacing;
  measured: boolean;
}>;

/** One family a video theme may name. */
export type VideoFont = BundledVideoFont | SystemVideoFont | CuratedVideoFont;

/** A curated family, its instances generated and measured from one font. */
export type CuratedVideoFont = Readonly<{
  label: string;
  source: "curated";
  face: string;
  stack: string;
  spacing: FontSpacing;
  measured: true;
}>;

/**
 * Every font family a video theme can name. Themes pick fonts from here,
 * never as free text, so a render can always load what a theme asks for.
 * Curated geometry is validated against exact generated instances. Legacy
 * `measured` flags retain the graphic eligibility of compatibility faces.
 */
export const VIDEO_FONT_REGISTRY = registry as Readonly<
  Record<VideoFontId, VideoFont>
>;

/**
 * Every registered font id, in registry order. The theme schema's font enum
 * and the font picker list these, so a theme can name any family here.
 */
export const VIDEO_FONT_IDS: readonly VideoFontId[] = objectKeys(registry);

/** CSS stacks of every registered font, for Mantine's font keys. */
export const VIDEO_FONT_STACKS: readonly string[] = VIDEO_FONT_IDS.map((id) => {
  return VIDEO_FONT_REGISTRY[id].stack;
});

function _isVideoFontId(value: string): value is VideoFontId {
  return Object.hasOwn(VIDEO_FONT_REGISTRY, value);
}

function _getVideoFontIdFromStack(stack: string): VideoFontId | undefined {
  return VIDEO_FONT_IDS.find((id) => {
    return VIDEO_FONT_REGISTRY[id].stack === stack;
  });
}

function _listBundledVideoFonts(): Array<
  BundledVideoFont & { id: VideoFontId }
> {
  return VIDEO_FONT_IDS.flatMap((id) => {
    const font = VIDEO_FONT_REGISTRY[id];
    return font.source === "bundled" ? [{ ...font, id }] : [];
  });
}

/** Finds bundled font faces from stacks for renderer font registration. */
export const VideoFonts = {
  /** True when `value` is a registered font id in `VIDEO_FONT_REGISTRY`. */
  isVideoFontId: _isVideoFontId,
  /** The registered font whose CSS stack this is, or undefined. */
  getVideoFontIdFromStack: _getVideoFontIdFromStack,
  /**
   * Bundled faces with their ids, for loading them before a render and for
   * writing `@font-face` rules.
   */
  listBundledVideoFonts: _listBundledVideoFonts,
};
