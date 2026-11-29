import { objectKeys } from "@avandar/utils";
import registry from "./videoFontRegistry.json";

/** A registered font id, such as `figtree` or `courier`. */
export type VideoFontId = keyof typeof registry;

/** A face shipped as a woff2 in `public/fonts` and loaded before rendering. */
export type BundledVideoFont = Readonly<{
  label: string;
  source: "bundled";
  file: string;
  face: string;
  weight: string;
  stack: string;
  measured: boolean;
}>;

/** A face expected on the rendering machine, such as Arial. */
export type SystemVideoFont = Readonly<{
  label: string;
  source: "system";
  stack: string;
  measured: boolean;
}>;

/** One family a video theme may name. */
export type VideoFont = BundledVideoFont | SystemVideoFont | CuratedVideoFont;

/** Exact measured families held internally until their browser admission. */
export type CuratedVideoFont = Readonly<{
  label: string;
  source: "curated";
  face: string;
  stack: string;
  measured: true;
  admitted: boolean;
}>;

/**
 * Every font family a video theme can name. Themes pick fonts from here,
 * never as free text, so a render can always load what a theme asks for.
 * Curated geometry is validated against exact generated instances. Legacy
 * `measured` flags retain the graphic eligibility of compatibility faces.
 * Internal families stay out of picker and legacy loading helpers.
 */
export const VIDEO_FONT_REGISTRY = registry as Readonly<
  Record<VideoFontId, VideoFont>
>;

/** Authored schema ids, including internal measured faces. */
export const VIDEO_FONT_SCHEMA_IDS: readonly VideoFontId[] =
  objectKeys(registry);

/** Admitted picker choices. Internal measured families are not advertised. */
export const VIDEO_FONT_IDS: readonly VideoFontId[] =
  VIDEO_FONT_SCHEMA_IDS.filter((id) => {
    const font = VIDEO_FONT_REGISTRY[id];
    return font.source !== "curated" || font.admitted;
  });

/** CSS stacks of every registered font, for Mantine's font keys. */
export const VIDEO_FONT_STACKS: readonly string[] = VIDEO_FONT_SCHEMA_IDS.map(
  (id) => {
    return VIDEO_FONT_REGISTRY[id].stack;
  },
);

function _isVideoFontId(value: string): value is VideoFontId {
  return Object.hasOwn(VIDEO_FONT_REGISTRY, value);
}

function _getVideoFontIdFromStack(stack: string): VideoFontId | undefined {
  return VIDEO_FONT_SCHEMA_IDS.find((id) => {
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
