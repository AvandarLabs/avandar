import type { StockPresetId } from "../stock/contracts/StockContract.types";
import type { VideoThemePatch } from "../videoTheme/videoTheme.types";

/** Authored override values expected for the four Atlas presets. */
export const APPROVED_OVERRIDES: ReadonlyArray<{
  themeId: string;
  preset: StockPresetId;
  patch: VideoThemePatch;
}> = [
  {
    themeId: "avandar-night",
    preset: "data-pipeline",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.ground", strokeWidth: 0 } },
        DataPipeline: {
          defaultProps: {
            activeTintAlpha: 0.085,
            activeStrokeWidth: 2,
            activeStrokeAlpha: 0.45,
            iconFillAlpha: 0.04,
            iconStrokeAlpha: 0,
          },
        },
      },
      other: {
        video: {
          semantic: {
            text: { graphic: { eyebrow: { color: "$color.textMuted" } } },
          },
        },
      },
    },
  },
  {
    themeId: "folio",
    preset: "source-merge",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.surface", strokeWidth: 1.3 } },
        Edge: { defaultProps: { strokeWidth: 3 } },
        SourceMerge: {
          defaultProps: {
            chipFillAlpha: 0.08,
            edgeAlpha: 0.9,
            outEdgeAlpha: 1,
            outEdgeWidth: 4.5,
            barHeight: 8,
            barAlpha: 1,
          },
        },
      },
    },
  },
  {
    themeId: "soundings",
    preset: "schema-mapping",
    patch: {
      components: {
        Edge: { defaultProps: { strokeWidth: 3 } },
        SchemaMapping: {
          defaultProps: {
            edgeAlpha: 1,
            dividerWidth: 1.6,
            checkSize: 11,
            ringAlpha: 0.8,
            ringStrokeWidth: 1.5,
          },
        },
      },
    },
  },
  {
    themeId: "meridian",
    preset: "metric-counter",
    patch: {
      components: {
        Panel: { defaultProps: { fill: "$color.ground", strokeWidth: 0 } },
        Pill: { defaultProps: { strokeAlpha: 0, fillAlpha: 0 } },
      },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                eyebrow: { color: "$color.textMuted" },
                figure: { color: "$color.accent" },
              },
            },
          },
        },
      },
    },
  },
];
