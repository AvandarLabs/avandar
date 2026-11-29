import controlSymbols400 from "../../textMetrics/data/controlSymbols/400.json";
import figtreeStudio400 from "../../textMetrics/data/figtreeStudio/400.json";
import figtreeStudio500 from "../../textMetrics/data/figtreeStudio/500.json";
import figtreeStudio600 from "../../textMetrics/data/figtreeStudio/600.json";
import figtreeStudio700 from "../../textMetrics/data/figtreeStudio/700.json";
import inter400 from "../../textMetrics/data/inter/400.json";
import inter500 from "../../textMetrics/data/inter/500.json";
import inter600 from "../../textMetrics/data/inter/600.json";
import inter700 from "../../textMetrics/data/inter/700.json";
import jetbrainsMono400 from "../../textMetrics/data/jetbrainsMono/400.json";
import jetbrainsMono500 from "../../textMetrics/data/jetbrainsMono/500.json";
import jetbrainsMono600 from "../../textMetrics/data/jetbrainsMono/600.json";
import jetbrainsMono700 from "../../textMetrics/data/jetbrainsMono/700.json";
import manifest from "../../textMetrics/data/manifest.json";
import symbols400 from "../../textMetrics/data/symbols/400.json";
import type {
  FontMetricFallbackBinding,
  FontMetricRecord,
} from "../../textMetrics/FontMetricRecord.types";
import type { TextFontSource } from "../../textMetrics/textMetrics.types";

/** Manifest-verified curated static font instance paired with its metrics. */
export type CuratedFontInstance = Readonly<
  (typeof manifest.instances)[number] & { font: Readonly<FontMetricRecord> }
>;

const RECORDS = [
  figtreeStudio400,
  figtreeStudio500,
  figtreeStudio600,
  figtreeStudio700,
  inter400,
  inter500,
  inter600,
  inter700,
  jetbrainsMono400,
  jetbrainsMono500,
  jetbrainsMono600,
  jetbrainsMono700,
  symbols400,
  controlSymbols400,
] as FontMetricRecord[];

const CURATED_FONT_INSTANCES: readonly CuratedFontInstance[] =
  manifest.instances.map((instance) => {
    const font = RECORDS.find((record) => {
      return (
        record.fontId === instance.fontId &&
        record.instanceId === instance.instanceId
      );
    });
    if (!font || font.assetSha256 !== instance.assetSha256) {
      throw new Error(
        `Missing exact font metric record: ${instance.fontId}/${instance.instanceId}`,
      );
    }
    return { ...instance, font };
  });

/**
 * Exact manifest-backed static font instances, fallback lookups, and CSS
 * family aliases bundled with the producer so browser and Node callers never
 * read metric files from disk. Use it for theme hashing, font loading, text
 * measurement, and HTML/SVG presentation.
 */
export const CuratedFontInstances = {
  /** Exact static instances paired with their verified metric records. */
  all: CURATED_FONT_INSTANCES,

  /**
   * Explicit fallback routes for measured runs, such as an arrow absent from
   * the primary face. The returned records bind actual fallback weights.
   */
  getFallbacks: ({
    fontId,
    instanceId,
  }: Readonly<{ fontId: string; instanceId: string }>): ReadonlyArray<
    Readonly<{
      binding: Readonly<FontMetricFallbackBinding>;
      font: Readonly<FontMetricRecord>;
    }>
  > => {
    return manifest.fallbackBindings
      .filter((binding) => {
        return binding.fontId === fontId && binding.instanceId === instanceId;
      })
      .map((binding) => {
        const instance = CURATED_FONT_INSTANCES.find((candidate) => {
          return (
            candidate.fontId === binding.fallbackFontId &&
            candidate.instanceId === binding.fallbackInstanceId
          );
        });
        if (
          !instance ||
          instance.assetSha256 !== binding.assetSha256 ||
          instance.metricsSha256 !== binding.metricsSha256
        ) {
          throw new Error(
            `Missing exact fallback record: ${binding.fallbackFontId}/${binding.fallbackInstanceId}`,
          );
        }
        return { binding, font: instance.font };
      });
  },

  /** Gets a measured glyph's exact family alias for HTML/SVG presentation. */
  getFontFamilyFromTextSource: (source: Readonly<TextFontSource>): string => {
    const instance = CURATED_FONT_INSTANCES.find((candidate) => {
      return (
        candidate.fontId === source.fontId &&
        candidate.instanceId === source.instanceId &&
        candidate.font.weight === source.weight &&
        candidate.assetSha256 === source.assetSha256 &&
        candidate.metricsSha256 === source.metricsSha256 &&
        candidate.font.algorithmVersion === source.algorithmVersion
      );
    });
    if (!instance) {
      throw new Error(
        `Unregistered measured source: ${source.fontId}/${source.instanceId}`,
      );
    }
    return `'${instance.font.provenance.familyName}'`;
  },
};
