import type { StockPresetId } from "../stock/contracts/StockContract.types";
import type { VideoThemePatch } from "../videoTheme/videoTheme.types";

/** Representative frames where Night's focal colour is visible. */
export const NIGHT_CITRON = [
  { preset: "metric-counter", frame: 132, role: "highlight" },
  { preset: "word-reveal", frame: 132, role: "accent" },
  { preset: "decision-fork", frame: 132, role: "accent" },
  { preset: "node-traversal", frame: 100, role: "accent" },
  { preset: "dot-matrix", frame: 100, role: "accent" },
  { preset: "scan-lines", frame: 88, role: "accent" },
  { preset: "status-cycle", frame: 84, role: "accent" },
  { preset: "exception-detour", frame: 145, role: "highlight" },
  { preset: "readiness-latch", frame: 85, role: "highlight" },
  { preset: "schedule-buffer", frame: 90, role: "highlight" },
  { preset: "pipeline-step-splice", frame: 115, role: "accent" },
  { preset: "expiring-lease", frame: 86, role: "accent" },
  { preset: "uncertainty-unfold", frame: 115, role: "highlight" },
  { preset: "priority-insertion", frame: 132, role: "highlight" },
  { preset: "feedback-refinement", frame: 90, role: "highlight" },
  { preset: "travel-time-network-frontier", frame: 100, role: "accent" },
  { preset: "location-uncertainty-boundary", frame: 102, role: "accent" },
  { preset: "gis-layer-intersection-tally", frame: 122, role: "accent" },
  { preset: "convoy-route-detour", frame: 112, role: "highlight" },
  { preset: "document-region-drift-check", frame: 112, role: "highlight" },
  { preset: "late-type-evidence", frame: 132, role: "highlight" },
  { preset: "invalid-table-quarantine", frame: 105, role: "highlight" },
  { preset: "wide-table-to-observations", frame: 100, role: "accent" },
] as const;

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
